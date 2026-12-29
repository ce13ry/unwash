import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { curriculumReleases } from './database/schema';
import { downloadRelease } from './release-file';

type Snapshot = Record<string, unknown>;

// Room for both scripts and the older releases some lessons still use.
const maxSnapshots = 6;

/**
 * Published releases never change, so a snapshot stays valid for the life of
 * the process. The largest is over 8 MB, so it comes from R2, which does not
 * charge for transfer. The database copy is the fallback.
 */
export function createSnapshotLoader(
  download?: (hash: string) => Promise<Snapshot>,
) {
  const snapshots = new Map<string, Snapshot>();
  const loading = new Map<string, Promise<Snapshot | undefined>>();

  async function read(database: NodePgDatabase, releaseId: string) {
    if (download) {
      const {
        rows: [release],
      } = await database.execute<{ hash: string | null }>(sql`
        select content_hash as hash from unwash.curriculum_releases where id = ${releaseId}
      `);
      if (!release?.hash) return undefined;
      try {
        return await download(release.hash);
      } catch (error) {
        // Repeated fallbacks use up the database's monthly transfer.
        console.error(
          JSON.stringify({
            code: 'RELEASE_FILE_FALLBACK',
            hash: release.hash,
            reason: error instanceof Error ? error.message : 'Unknown error',
          }),
        );
      }
    }
    const {
      rows: [release],
    } = await database.execute<{ snapshot: Snapshot | null }>(sql`
      select snapshot from unwash.curriculum_releases where id = ${releaseId}
    `);
    return release?.snapshot ?? undefined;
  }

  /** The content of one release. Callers must not modify it. */
  return async (database: NodePgDatabase, releaseId: string) => {
    const cached = snapshots.get(releaseId);
    if (cached) return cached;
    // Requests that arrive together share one download. If it fails, this
    // request tries with its own connection.
    let current: Promise<Snapshot | undefined> | undefined;
    while ((current = loading.get(releaseId))) {
      const shared = await current.catch(() => undefined);
      if (shared) return shared;
    }
    const pending = read(database, releaseId);
    loading.set(releaseId, pending);
    try {
      const snapshot = await pending;
      if (!snapshot) return undefined;
      if (!snapshots.has(releaseId) && snapshots.size >= maxSnapshots)
        snapshots.delete(snapshots.keys().next().value!);
      snapshots.set(releaseId, snapshot);
      return snapshot;
    } finally {
      if (loading.get(releaseId) === pending) loading.delete(releaseId);
    }
  };
}

// Local databases and tests hold releases that are not on R2.
export const loadSnapshot = createSnapshotLoader(
  process.env.VERCEL === '1' ? downloadRelease : undefined,
);

/** Only the parts of a release that the placement questions use. */
export const placementSnapshot = sql<unknown>`jsonb_build_object(
  'release', ${curriculumReleases.snapshot} -> 'release',
  'placement', ${curriculumReleases.snapshot} -> 'placement',
  'levels', ${curriculumReleases.snapshot} -> 'levels',
  'sentences', (
    select coalesce(jsonb_agg(sentence), '[]')
    from jsonb_array_elements(${curriculumReleases.snapshot} -> 'sentences') as sentence
    where sentence ->> 'purpose' = 'placement'
  ),
  'characters', (
    select coalesce(jsonb_agg(jsonb_build_object('id', entry -> 'id', 'level', entry -> 'level')), '[]')
    from jsonb_array_elements(${curriculumReleases.snapshot} -> 'characters') as entry
  )
)`;
