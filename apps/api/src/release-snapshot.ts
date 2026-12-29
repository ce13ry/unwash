import { sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { curriculumReleases } from './database/schema';

type Snapshot = Record<string, unknown>;

// Published releases never change, so their content stays valid for the life of
// the process. The largest is over 8 MB, too much to fetch for every request.
// Sentences are about half of it and many screens never use them, so they are
// fetched on their own. There is room for two scripts and their older releases.
const maxCached = 6;

function cachedContent<T extends object>(content: SQL) {
  const cache = new Map<string, T>();
  return async (database: NodePgDatabase, releaseId: string) => {
    const cached = cache.get(releaseId);
    if (cached) {
      // Keep releases in use and drop the one unused for longest.
      cache.delete(releaseId);
      cache.set(releaseId, cached);
      return cached;
    }
    const {
      rows: [release],
    } = await database.execute<{ content: T | null }>(sql`
      select ${content} as content from unwash.curriculum_releases where id = ${releaseId}
    `);
    if (!release?.content) return undefined;
    if (cache.size >= maxCached) cache.delete(cache.keys().next().value!);
    cache.set(releaseId, release.content);
    return release.content;
  };
}

/** A release without its sentences. Callers must not modify it. */
export const loadSnapshot = cachedContent<Snapshot>(
  sql`snapshot - array['sentences', 'sources', 'week']`,
);

/** The sentences of one release. Callers must not modify them. */
export const loadSentences = cachedContent<unknown[]>(
  sql`snapshot -> 'sentences'`,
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
