// Starts the built API function outside the repository, so a missing dependency
// fails here instead of after deployment.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const output = new URL('../.vercel/output/', import.meta.url);
const artifacts = JSON.parse(
  await readFile(
    new URL('../.vercel/sentry-artifacts.json', import.meta.url),
    'utf8',
  ),
);
const browserMaps = (await readdir(artifacts.browser)).filter((name) =>
  name.endsWith('.js.map'),
);
assert.ok(browserMaps.length > 0);
let hasMain = false;
for (const name of browserMaps) {
  assert.match(name, /^[\w-]{1,80}-[\w-]{8}\.js\.map$/u);
  const map = JSON.parse(await readFile(join(artifacts.browser, name), 'utf8'));
  assert.equal(map.version, 3);
  hasMain ||= map.sources.some((source) => source.endsWith('/src/main.tsx'));
}
assert.ok(hasMain, 'The browser entrypoint has a private source map');
const serverMap = JSON.parse(
  await readFile(join(artifacts.server, 'index.js.map'), 'utf8'),
);
assert.equal(serverMap.version, 3);
assert.ok(
  serverMap.sources.some((source) => source.endsWith('/api/src/app.ts')),
);
assert.ok(
  (await readdir(output, { recursive: true })).every(
    (name) => !name.endsWith('.map'),
  ),
);

// A missing static file falls through to index.html with a 200, so a mistyped
// manifest or icon path would otherwise fail without an error.
const staticFile = (path) => readFile(new URL('static/' + path, output));
const config = JSON.parse(
  await readFile(new URL('config.json', output), 'utf8'),
);
const page = await staticFile('index.html').then(String);
const linked = [...page.matchAll(/(?:href|src)="\/([^"]+)"/gu)].map(
  ([, path]) => path,
);
for (const path of linked) await staticFile(path);
for (const path of [
  'manifest.webmanifest',
  'favicon.png',
  'apple-touch-icon.png',
])
  assert.ok(linked.includes(path), `index.html links ${path}`);
assert.match(page, /name="viewport"[^>]*viewport-fit=cover/u);

const pngSize = (bytes, path) => {
  assert.equal(bytes.toString('latin1', 1, 4), 'PNG', path);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
};
assert.equal(
  pngSize(await staticFile('apple-touch-icon.png'), 'apple-touch-icon.png'),
  '180x180',
);

const manifest = JSON.parse(await staticFile('manifest.webmanifest'));
assert.equal(
  config.overrides['manifest.webmanifest'].contentType,
  'application/manifest+json',
);
assert.equal(manifest.id, '/');
assert.equal(manifest.name, 'Unwash');
assert.ok(manifest.short_name && manifest.description);
assert.equal(manifest.display, 'standalone');
const manifestUrl = 'https://unwash.example/manifest.webmanifest';
for (const key of ['start_url', 'scope'])
  assert.equal(
    new URL(manifest[key], manifestUrl).href,
    'https://unwash.example/',
    key,
  );
const tokens = await readFile(
  new URL('../apps/web/src/design/tokens.css', import.meta.url),
  'utf8',
);
const paper = /--surface-paper: (#[0-9a-f]{6});/u.exec(tokens)[1];
assert.equal(manifest.theme_color, paper);
assert.equal(manifest.background_color, paper);
assert.ok(page.includes(`name="theme-color" content="${paper}"`));
for (const { src, sizes, type } of manifest.icons) {
  assert.doesNotMatch(src, /^(?:\/|https?:)/u, 'Icon paths stay relative');
  assert.equal(type, 'image/png');
  assert.equal(pngSize(await staticFile(src), src), sizes, src);
}
const iconSizes = (purpose) =>
  manifest.icons
    .filter((icon) => (icon.purpose ?? 'any') === purpose)
    .map(({ sizes }) => sizes);
assert.deepEqual(iconSizes('any'), ['192x192', '512x512']);
assert.deepEqual(iconSizes('maskable'), ['512x512']);

// A worker that answered requests could serve an old lesson.
const worker = await staticFile('push-worker.js').then(String);
assert.match(worker, /addEventListener\('push'/u);
assert.doesNotMatch(worker, /addEventListener\('fetch'|\bcaches\b/u);

const copy = await mkdtemp(join(tmpdir(), 'unwash-api-'));
Object.assign(process.env, {
  APP_ENV: 'preview',
  CLERK_AUTHORIZED_PARTIES: 'https://preview.example.com',
  CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
  CLERK_SECRET_KEY: 'sk_test_fixture',
  DATABASE_URL: 'postgresql://fixture.invalid/unwash',
});

await cp(new URL('functions/api.func/', output), copy, { recursive: true });
const { default: listener } = createRequire(import.meta.url)(
  join(copy, 'index.js'),
);
const server = createServer(listener);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

try {
  const origin = `http://127.0.0.1:${server.address().port}`;
  const expected = {
    '/api/health': 200,
    '/api/health/database': 404,
    '/api/trpc/auth.me': 401,
    '/api/account/export': 401,
    '/api/account/deletion': 401,
  };
  Object.assign(expected, { '/api': 404, '/api/nope': 404 });
  for (const [path, status] of Object.entries(expected)) {
    const response = await fetch(origin + path);
    await response.json();
    assert.equal(response.status, status, path);
    assert.ok(response.headers.get('x-request-id'), path);
    assert.equal(response.headers.get('cache-control'), 'no-store', path);
  }

  // Vercel calls this path every 15 minutes with the schedule's secret.
  assert.deepEqual(config.schedules, {
    'daily-reminder': {
      schedule: '*/15 * * * *',
      path: '/api/reminders/send',
    },
  });
  const unsigned = await fetch(origin + '/api/reminders/send', {
    method: 'POST',
  });
  assert.equal(unsigned.status, 401);

  const { routes } = config;
  const target = (path) =>
    routes.find(({ src, dest }) => dest && new RegExp(src).test(path))?.dest;
  assert.equal(target('/api'), '/api');
  assert.equal(target('/api/nope'), '/api');
  assert.equal(target('/apiary'), '/index.html');
  assert.equal(target('/__s01/verify'), '/index.html');
  const [securityRoute] = routes;
  assert.equal(securityRoute.continue, true);
  for (const path of ['/home', '/assets/index.js', '/api/health'])
    assert.match(path, new RegExp(securityRoute.src));
  const headers = securityRoute.headers;
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.match(headers['Permissions-Policy'], /microphone=\(\)/u);
  assert.match(headers['Content-Security-Policy'], /frame-ancestors 'none'/u);
  assert.match(
    headers['Content-Security-Policy'],
    /media-src https:\/\/unwash-audio\.ubcguessr\.com$/u,
  );
  assert.doesNotMatch(headers['Content-Security-Policy'], /'unsafe-eval'/u);

  // File names in /assets change with their content. A missing asset must not
  // answer with index.html, which browsers would then keep under its URL.
  const phase = (name) => {
    const start = routes.findIndex(({ handle }) => handle === name) + 1;
    assert.ok(start > 0, name);
    const end = routes.findIndex(({ handle }, i) => i >= start && handle);
    return routes.slice(start, end < 0 ? undefined : end);
  };
  const missing = (path) =>
    phase('filesystem').find(({ src }) => new RegExp(src).test(path));
  assert.equal(missing('/assets/old-font.woff2').status, 404);
  assert.equal(missing('/home').dest, '/index.html');
  const [cacheRoute, ...others] = phase('hit');
  assert.deepEqual(others, []);
  assert.equal(cacheRoute.continue, true);
  assert.equal(
    cacheRoute.headers['Cache-Control'],
    'public, max-age=31536000, immutable',
  );
  assert.match('/assets/font.woff2', new RegExp(cacheRoute.src));
  for (const path of ['/index.html', '/push-worker.js', '/api/health'])
    assert.doesNotMatch(path, new RegExp(cacheRoute.src));
  console.log('Built API function starts and answers correctly.');
  console.log('Web app manifest and icons are valid.');
} finally {
  server.close();
  await rm(copy, { force: true, recursive: true });
}
