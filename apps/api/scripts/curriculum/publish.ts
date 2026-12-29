import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Pool, type PoolClient } from 'pg';
import { downloadRelease } from '../../src/release-file';
import { migrationConnection } from '../migration-runner';
import { compileRelease } from './compile';
import { publishRelease, repointRelease } from './publication';
import {
  approvedReleases,
  approvedTraditionalReleases,
  firstRelease,
} from './published';

const registry = fileURLToPath(
  new URL('../../../../curriculum/', import.meta.url),
);

async function asOwner<T>(client: PoolClient, work: () => Promise<T>) {
  await client.query('begin read only');
  try {
    await client.query('set local role unwash_owner');
    return await work();
  } finally {
    await client.query('rollback');
  }
}

const readStatus = (client: PoolClient, track: string) =>
  asOwner(client, async () => {
    const { rows } = await client.query<{ version: string; hash: string }>(
      `
      select release.version, release.content_hash as hash
      from unwash.active_curriculum_releases as active
      join unwash.tracks as track on track.id = active.track_id
      join unwash.curriculum_releases as release on release.id = active.release_id
      where track.code = $1
    `,
      [track],
    );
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
      track: { type: 'string', default: 'mandarin-simplified' },
      undo: { type: 'boolean', default: false },
    },
  });
  const { MIGRATION_DATABASE_URL: databaseUrl } = process.env;
  if (!databaseUrl) throw new Error('Missing MIGRATION_DATABASE_URL.');
  const { track } = values;
  if (track !== 'mandarin-simplified' && track !== 'mandarin-traditional')
    throw new Error('Choose mandarin-simplified or mandarin-traditional.');
  const steps =
    track === 'mandarin-traditional'
      ? approvedTraditionalReleases
      : [{ version: firstRelease, approval: undefined }, ...approvedReleases];
  const releases = await Promise.all(
    steps.map(({ version }) =>
      compileRelease(registry, join(registry, 'releases', track, version)),
    ),
  );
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

  const status = () => withClient((client) => readStatus(client, track));
  const active = await status();
  console.log(`Live ${track} lessons: ${active?.version ?? 'none'}`);
  const current = releases.findIndex(({ hash }) => hash === active?.hash);
  // A new track starts with its first release.
  if (current < 0 && (active || track === 'mandarin-simplified'))
    throw new Error(
      'The live release is not one of the approved releases. Nothing was changed.',
    );
  // Each release builds on the one before it, so move one step at a time.
  const next = current + (values.undo ? -1 : 1);
  const from = releases[current];
  const to = releases[next];
  const target = to?.snapshot.release.version;
  if (!to) {
    console.log(
      `There is no ${values.undo ? 'earlier' : 'later'} approved release. Nothing to do.`,
    );
  } else if (!values['confirm-publication']) {
    console.log(`Ready to switch to ${target}. Nothing was changed.`);
  } else {
    // Without its file on R2, every server start would download the release
    // from the database. Undo must work even when R2 does not.
    if (!values.undo) await downloadRelease(to.hash);
    await withClient(allowPublisher);
    // Published releases stay in the database, so switching back or forward again only moves the pointer.
    const known = await withClient((client) => isPublished(client, to.hash));
    if (known && from)
      await repointRelease(
        pool,
        track,
        from.snapshot.release.releaseId,
        to.snapshot.release.releaseId,
      );
    else
      await publishRelease(
        pool,
        to,
        steps[next]!.approval,
        join(registry, 'media'),
        from,
      );
    console.log(`Live ${track} lessons: ${(await status())?.version}`);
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
