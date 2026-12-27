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
