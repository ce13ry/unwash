import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Pool, type PoolClient } from 'pg';
import { migrationConnection } from '../migration-runner';
import { compileRelease } from './compile';
import { publishRelease, repointRelease } from './publication';

const registry = fileURLToPath(
  new URL('../../../../curriculum/', import.meta.url),
);
// Owner approval recorded in docs/evidence/transit-v2-review.md.
const version = 'transit-v2';
const parentVersion = 's04-transit-v1';
const approval = {
  reviewer: 'project-owner',
  reviewedAt: '2026-12-27T01:31:00Z',
  compilerVersion: 1,
  candidateHash:
    'dd6eecd0a69ffdb8eac558f67073a6fa7d704b88022db37985ec21110be2d2b7',
  reportHash:
    'a270830df7336608a82d40b7fd4fb61ab49bbef00a32945ee2e9d5dee790c367',
  parentHash:
    'c673fcefb69448e8df8dd2360c22f43bc57408c67a750335d80a0d9d65175523',
  expectedActiveReleaseId: '019b54a0-2000-7000-8000-000000000401',
  activate: true,
};

async function asOwner<T>(client: PoolClient, work: () => Promise<T>) {
  await client.query('begin read only');
  try {
    await client.query('set local role unwash_owner');
    return await work();
  } finally {
    await client.query('rollback');
  }
}

const readStatus = (client: PoolClient) =>
  asOwner(client, async () => {
    const { rows } = await client.query<{ version: string; hash: string }>(`
      select release.version, release.content_hash as hash
      from unwash.active_curriculum_releases as active
      join unwash.tracks as track on track.id = active.track_id
      join unwash.curriculum_releases as release on release.id = active.release_id
      where track.code = 'mandarin-simplified'
    `);
    return rows[0];
  });

const isPublished = (client: PoolClient, hash: string) =>
  asOwner(client, async () => {
    const { rowCount } = await client.query(
      'select from unwash.curriculum_releases where content_hash = $1',
      [hash],
    );
    return Boolean(rowCount);
  });

/** Creating a role does not let its creator switch to it on PostgreSQL 16 and later. */
async function allowPublisher(client: PoolClient) {
  const {
    rows: [membership],
  } = await client.query<{ allowed: boolean }>(
    "select pg_has_role(current_user, 'unwash_publisher', 'SET') as allowed",
  );
  if (!membership?.allowed)
    await client.query(
      'grant unwash_publisher to postgres with inherit false, set true',
    );
}

let pool: Pool | undefined;
try {
  const { values } = parseArgs({
    options: {
      'project-ref': { type: 'string' },
      'confirm-publication': { type: 'boolean', default: false },
      undo: { type: 'boolean', default: false },
    },
  });
  const { MIGRATION_DATABASE_URL: databaseUrl } = process.env;
  if (!databaseUrl) throw new Error('Missing MIGRATION_DATABASE_URL.');
  const releases = join(registry, 'releases', 'mandarin-simplified');
  const parent = await compileRelease(registry, join(releases, parentVersion));
  const candidate = await compileRelease(registry, join(releases, version));
  const [from, to] = values.undo ? [candidate, parent] : [parent, candidate];
  pool = new Pool({
    ...migrationConnection(databaseUrl, values['project-ref']),
    max: 1,
  });
  const withClient = async <T>(work: (client: PoolClient) => Promise<T>) => {
    const client = await pool!.connect();
    try {
      return await work(client);
    } finally {
      client.release();
    }
  };

  const active = await withClient(readStatus);
  console.log(`Live lessons: ${active?.version ?? 'none'}`);
  const target = to.snapshot.release.version;
  if (active?.hash === to.hash) {
    console.log(`${target} is already live. Nothing to do.`);
  } else if (active?.hash !== from.hash) {
    throw new Error(
      `Expected ${from.snapshot.release.version} to be live. Nothing was changed.`,
    );
  } else if (!values['confirm-publication']) {
    console.log(`Ready to switch to ${target}. Nothing was changed.`);
  } else {
    await withClient(allowPublisher);
    // Published releases stay in the database, so switching back or forward again only moves the pointer.
    const known = await withClient((client) => isPublished(client, to.hash));
    if (known)
      await repointRelease(
        pool,
        'mandarin-simplified',
        from.snapshot.release.releaseId,
        to.snapshot.release.releaseId,
      );
    else
      await publishRelease(
        pool,
        candidate,
        approval,
        join(registry, 'media'),
        parent,
      );
    console.log(`Live lessons: ${(await withClient(readStatus))?.version}`);
  }
} catch (error) {
  const message =
    error instanceof Error ? error.message : 'Publication failed.';
  console.error(
    message.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[database URL]'),
  );
  process.exitCode = 1;
} finally {
  await pool?.end();
}
