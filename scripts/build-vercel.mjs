// Writes the deployable site to .vercel/output (Vercel Build Output API v3).
// Bundling the API here means CI starts the same file that Vercel runs.
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const output = new URL('.vercel/output/', root);
const apiFunction = new URL('functions/api.func/', output);
const writeJson = (url, value) =>
  writeFile(url, `${JSON.stringify(value, null, 2)}\n`);

await rm(output, { force: true, recursive: true });
await mkdir(apiFunction, { recursive: true });
await cp(new URL('apps/web/dist/', root), new URL('static/', output), {
  recursive: true,
});

await build({
  bundle: true,
  entryPoints: [fileURLToPath(new URL('apps/api/src/vercel.ts', root))],
  // Optional pg add-on that this project does not install.
  external: ['pg-native'],
  format: 'cjs',
  logLevel: 'warning',
  outfile: fileURLToPath(new URL('index.js', apiFunction)),
  platform: 'node',
  target: 'node24',
});

await writeJson(new URL('.vc-config.json', apiFunction), {
  handler: 'index.js',
  launcherType: 'Nodejs',
  maxDuration: 30,
  // Cleveland, the same AWS region as the database.
  regions: ['cle1'],
  runtime: 'nodejs24.x',
  shouldAddHelpers: false,
});

await writeJson(new URL('config.json', output), {
  version: 3,
  routes: [
    // API paths never fall through to the web app.
    { src: '^/api(?:/.*)?$', dest: '/api' },
    { handle: 'filesystem' },
    { src: '^/.*$', dest: '/index.html' },
  ],
});
