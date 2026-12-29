// Runs the current branch with real Clerk test sign-in and a database on this PC.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client, Pool } from 'pg';
import { compileRelease } from './curriculum/compile';
import { publishRelease } from './curriculum/publication';
import { approvedTraditionalReleases } from './curriculum/published';
import { loadMigrations, runMigrations } from './migration-runner';

const name = 'unwash_preview';
const webOrigin = 'http://localhost:5173';
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const curriculum = join(repository, 'curriculum');
const releases = [
  {
    // Approval recorded in docs/archive/evidence/s04/verification.md.
    version: 's04-transit-v1',
    reviewedAt: '2026-12-24T22:58:02Z',
    candidateHash:
      'c673fcefb69448e8df8dd2360c22f43bc57408c67a750335d80a0d9d65175523',
    reportHash:
      '188506e562ab9ef8bc6cf55e7dd44a9c9b1cab1d98a90408ce7cf07f4a0747d9',
  },
  {
    // Approval recorded in docs/archive/evidence/transit-v2-review.md.
    version: 'transit-v2',
    reviewedAt: '2026-12-27T01:31:00Z',
    candidateHash:
      'dd6eecd0a69ffdb8eac558f67073a6fa7d704b88022db37985ec21110be2d2b7',
    reportHash:
      'a270830df7336608a82d40b7fd4fb61ab49bbef00a32945ee2e9d5dee790c367',
  },
];

const operator = new URL(
  process.env.PREVIEW_DATABASE_URL ??
    'postgresql://postgres:postgres@127.0.0.1:54329/unwash',
);
if (operator.hostname !== '127.0.0.1')
  throw new Error('The local preview only uses a database on 127.0.0.1.');

const admin = new Client({ connectionString: operator.href });
await admin.connect();
const { rowCount } = await admin.query(
  'select from pg_database where datname = $1',
  [name],
);
if (!rowCount) await admin.query(`create database ${name}`);
await admin.end();

const target = new URL(operator);
target.pathname = '/' + name;
await runMigrations(
  { connectionString: target.href, ssl: false },
  await loadMigrations(),
);
const pool = new Pool({ connectionString: target.href });
await pool.query("alter role unwash_api password 'preview'");
let parent: Awaited<ReturnType<typeof compileRelease>> | undefined;
for (const { version, ...approval } of releases) {
  const release = await compileRelease(
    curriculum,
    join(curriculum, 'releases', 'mandarin-simplified', version),
  );
  await publishRelease(
    pool,
    release,
    {
      ...approval,
      reviewer: 'project-owner',
      compilerVersion: 1,
      parentHash: parent?.hash ?? null,
      expectedActiveReleaseId: parent?.snapshot.release.releaseId ?? null,
      activate: true,
    },
    join(curriculum, 'media'),
    parent,
  );
  parent = release;
}
for (const { version, approval } of approvedTraditionalReleases)
  await publishRelease(
    pool,
    await compileRelease(
      curriculum,
      join(curriculum, 'releases', 'mandarin-traditional', version),
    ),
    approval,
    join(curriculum, 'media'),
  );
const { rows: active } = await pool.query<{ name: string }>(
  `select track.code || ' ' || release.version as name
   from unwash.active_curriculum_releases as active
   join unwash.tracks as track on track.id = active.track_id
   join unwash.curriculum_releases as release on release.id = active.release_id
   order by track.code`,
);
await pool.end();
console.log(
  `Preview database ready with ${active.map(({ name }) => name).join(', ')}.`,
);

const probe = createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const apiPort = String((probe.address() as AddressInfo).port);
probe.close();

const runtime = new URL(target);
runtime.username = 'unwash_api';
runtime.password = 'preview';
const start = (directory: string, args: string[], env = {}) =>
  spawn(process.execPath, args, {
    cwd: join(repository, 'apps', directory),
    env: { ...process.env, API_PORT: apiPort, ...env },
    stdio: 'inherit',
  });
const children = [
  start('api', ['--env-file=.env.local', '--import', 'tsx', 'src/dev.ts'], {
    APP_ENV: 'local',
    CLERK_AUTHORIZED_PARTIES: webOrigin,
    DATABASE_URL: runtime.href,
  }),
  start('web', [
    join('node_modules', 'vite', 'bin', 'vite.js'),
    '--port',
    '5173',
    '--strictPort',
  ]),
];
const stop = () => {
  for (const child of children) child.kill();
};
for (const child of children) child.once('exit', stop);
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
console.log(`Open ${webOrigin}`);
