import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { URL } from 'node:url';
import { chromium, expect, test } from '@playwright/test';

const output = new URL('../../../.vercel/output/', import.meta.url);
const contentTypes = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.png': 'image/png',
};

// Serves the deployable files with the headers and fallback Vercel applies.
async function serveBuild() {
  const { overrides, routes } = JSON.parse(
    await readFile(new URL('config.json', output), 'utf8'),
  );
  const server = createServer(async (request, response) => {
    let name = new URL(request.url, 'http://localhost').pathname.slice(1);
    const body = await readFile(new URL('static/' + name, output)).catch(() => {
      name = 'index.html';
      return readFile(new URL('static/index.html', output));
    });
    response.writeHead(200, {
      ...routes[0].headers,
      'Content-Type':
        overrides[name]?.contentType ??
        contentTypes[extname(name)] ??
        'application/octet-stream',
    });
    response.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

test('Chrome can install the built app and offers to', async ({ channel }) => {
  const server = await serveBuild();
  const profile = await mkdtemp(join(tmpdir(), 'unwash-install-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel,
    // Chrome otherwise waits for 30 seconds of use before it offers.
    args: ['--bypass-app-banner-engagement-checks'],
  });
  try {
    const page = context.pages()[0];
    const blocked = [];
    page.on('console', (message) => {
      if (/manifest|icon/iu.test(message.text())) blocked.push(message.text());
    });
    await page.addInitScript(() => {
      globalThis.addEventListener('beforeinstallprompt', () => {
        globalThis.installOffered = true;
      });
    });
    // A nested address proves that the links do not depend on the page path.
    await page.goto(
      `http://127.0.0.1:${server.address().port}/onboarding/track`,
    );
    const session = await context.newCDPSession(page);
    const manifest = await session.send('Page.getAppManifest');
    expect(manifest.url).toMatch(/\/manifest\.webmanifest$/u);
    expect(manifest.errors).toEqual([]);
    expect(JSON.parse(manifest.data).name).toBe('Unwash');
    const { installabilityErrors } = await session.send(
      'Page.getInstallabilityErrors',
    );
    expect(installabilityErrors).toEqual([]);
    await page.locator('body').click();
    await expect
      .poll(() => page.evaluate(() => globalThis.installOffered))
      .toBe(true);
    expect(blocked).toEqual([]);
  } finally {
    await context.close();
    server.close();
    await rm(profile, { force: true, recursive: true, maxRetries: 5 });
  }
});

test('the built app shows a reminder that is pushed to it', async ({
  channel,
}) => {
  const server = await serveBuild();
  const profile = await mkdtemp(join(tmpdir(), 'unwash-push-'));
  const context = await chromium.launchPersistentContext(profile, { channel });
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    await context.grantPermissions(['notifications'], { origin });
    const page = context.pages()[0];
    await page.goto(origin);
    const session = await context.newCDPSession(page);
    const registered = new Promise((resolve) =>
      session.on(
        'ServiceWorker.workerRegistrationUpdated',
        ({ registrations: [first] }) => first && resolve(first.registrationId),
      ),
    );
    await session.send('ServiceWorker.enable');
    await page.evaluate(async () => {
      const { serviceWorker } = globalThis.navigator;
      await serviceWorker.register('/push-worker.js');
      await serviceWorker.ready;
    });
    const registrationId = await registered;
    const shown = () =>
      page.evaluate(async () => {
        const { ready } = globalThis.navigator.serviceWorker;
        return (await (await ready).getNotifications()).map(
          ({ title, body, tag, badge }) => ({
            title,
            body,
            tag,
            badge: badge && new globalThis.URL(badge).pathname,
          }),
        );
      });
    // The second message is unreadable and falls back to the lesson wording.
    for (const [data, title, body] of [
      [
        JSON.stringify({
          title: 'Sunday review',
          body: "Don't forget your Sunday review.",
        }),
        'Sunday review',
        "Don't forget your Sunday review.",
      ],
      ['not json', 'Daily lesson', "Don't forget your daily lesson."],
    ]) {
      await session.send('ServiceWorker.deliverPushMessage', {
        origin,
        registrationId,
        data,
      });
      await expect
        .poll(shown)
        .toEqual([
          { title, body, tag: 'daily-reminder', badge: '/badge-96.png' },
        ]);
    }
  } finally {
    await context.close();
    server.close();
    await rm(profile, { force: true, recursive: true, maxRetries: 5 });
  }
});
