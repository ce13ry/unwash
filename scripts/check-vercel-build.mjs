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

  const { routes } = JSON.parse(
    await readFile(new URL('config.json', output), 'utf8'),
  );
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
  console.log('Built API function starts and answers correctly.');
} finally {
  server.close();
  await rm(copy, { force: true, recursive: true });
}
