// Starts the built API function outside the repository, so a missing dependency
// fails here instead of after deployment.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const output = new URL('../.vercel/output/', import.meta.url);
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
  const expected = { '/api/health': 200, '/api/trpc/auth.me': 401 };
  Object.assign(expected, { '/api': 404, '/api/nope': 404 });
  for (const [path, status] of Object.entries(expected)) {
    const response = await fetch(origin + path);
    await response.json();
    assert.equal(response.status, status, path);
    assert.ok(response.headers.get('x-request-id'), path);
  }

  const { routes } = JSON.parse(
    await readFile(new URL('config.json', output), 'utf8'),
  );
  const target = (path) =>
    routes.find(({ src }) => src && new RegExp(src).test(path))?.dest;
  assert.equal(target('/api'), '/api');
  assert.equal(target('/api/nope'), '/api');
  assert.equal(target('/apiary'), '/index.html');
  assert.equal(target('/__s01/verify'), '/index.html');
  console.log('Built API function starts and answers correctly.');
} finally {
  server.close();
  await rm(copy, { force: true, recursive: true });
}
