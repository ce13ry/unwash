// Writes the deployable site to .vercel/output (Vercel Build Output API v3).
// Bundling the API here means CI starts the same file that Vercel runs.
import {
  appendFile,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { deploymentHeaders } from '../apps/web/deployment-headers.mjs';

const root = new URL('../', import.meta.url);
const output = new URL('.vercel/output/', root);
const apiFunction = new URL('functions/api.func/', output);
const webDist = new URL('apps/web/dist/', root);
const writeJson = (url, value) =>
  writeFile(url, `${JSON.stringify(value, null, 2)}\n`);

await rm(output, { force: true, recursive: true });
await mkdir(apiFunction, { recursive: true });
await cp(webDist, new URL('static/', output), {
  recursive: true,
  filter: (path) => !path.endsWith('.map'),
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
  sourcemap: 'external',
  target: 'node24',
});

const artifacts = await mkdtemp(
  fileURLToPath(new URL('.vercel/sentry-', root)),
);
const serverArtifacts = join(artifacts, 'api');
const browserArtifacts = join(artifacts, 'assets');
await mkdir(serverArtifacts);
await mkdir(browserArtifacts);
await rename(
  new URL('index.js.map', apiFunction),
  join(serverArtifacts, 'index.js.map'),
);
await cp(new URL('index.js', apiFunction), join(serverArtifacts, 'index.js'));
await appendFile(
  join(serverArtifacts, 'index.js'),
  '\n//# sourceMappingURL=index.js.map\n',
);
const webAssets = new URL('assets/', webDist);
for (const name of await readdir(webAssets)) {
  if (!name.endsWith('.js.map')) continue;
  const script = name.slice(0, -4);
  await cp(new URL(name, webAssets), join(browserArtifacts, name));
  await cp(new URL(script, webAssets), join(browserArtifacts, script));
  await appendFile(
    join(browserArtifacts, script),
    `\n//# sourceMappingURL=${name}\n`,
  );
}
await writeJson(new URL('.vercel/sentry-artifacts.json', root), {
  server: serverArtifacts,
  browser: browserArtifacts,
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
  overrides: {
    'manifest.webmanifest': { contentType: 'application/manifest+json' },
  },
  // The free plan can start each run up to 15 minutes late.
  schedules: {
    'daily-reminder': {
      schedule: '*/15 * * * *',
      path: '/api/reminders/send',
    },
  },
  routes: [
    { src: '^/.*$', headers: deploymentHeaders(), continue: true },
    // API paths never fall through to the web app.
    { src: '^/api(?:/.*)?$', dest: '/api' },
    { handle: 'filesystem' },
    // A missing asset must not answer with a page that browsers then keep.
    { src: '^/assets/.*$', status: 404 },
    { src: '^/.*$', dest: '/index.html' },
    // Asset names change with their content, so browsers can keep the files.
    { handle: 'hit' },
    {
      src: '^/assets/.*$',
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
      continue: true,
      important: true,
    },
  ],
});
