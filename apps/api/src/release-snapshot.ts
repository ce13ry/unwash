import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { curriculumReleases } from './database/schema';

type Snapshot = Record<string, unknown>;

// Published releases never change, so a snapshot stays valid for the life of
// the process. The largest is over 8 MB, too much to fetch for every request.
const snapshots = new Map<string, Snapshot>();
const maxSnapshots = 3;

/** The content of one release. Callers must not modify it. */
export async function loadSnapshot(
  database: NodePgDatabase,
  releaseId: string,
) {
  const cached = snapshots.get(releaseId);
  if (cached) return cached;
  const {
    rows: [release],
  } = await database.execute<{ snapshot: Snapshot | null }>(sql`
    select snapshot from unwash.curriculum_releases where id = ${releaseId}
  `);
  const snapshot = release?.snapshot;
  if (!snapshot) return undefined;
  if (snapshots.size >= maxSnapshots)
    snapshots.delete(snapshots.keys().next().value!);
  snapshots.set(releaseId, snapshot);
  return snapshot;
}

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
