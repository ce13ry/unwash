import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { compileRelease } from '../scripts/curriculum/compile';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
} from './database-fixtures';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));

export const at = (instant: string) => () => new Date(instant);

/** A migrated database with a published release and the restricted API role. */
export async function reminderDatabase() {
  const db = await disposableDatabase();
  await runMigrations(db.connection, await loadMigrations());
  await seedFoundation(db.pool);
  const { snapshot, hash } = await compileRelease(
    root,
    join(root, 'releases', 'mandarin-simplified', 's04-transit-v1'),
  );
  const { releaseId, version } = snapshot.release;
  await db.pool.query(
    `insert into unwash.curriculum_releases (id, track_id, version, snapshot, content_hash, publication_evidence)
     values ($1, $2, $3, $4, $5, jsonb_build_object('candidateHash', $5::text, 'reportHash', repeat('b', 64), 'reviewer', 'local-test-fixture'))`,
    [releaseId, fixture.simplified, version, snapshot, hash],
  );
  await db.pool.query(
    'insert into unwash.active_curriculum_releases (track_id, release_id) values ($1, $2)',
    [fixture.simplified, releaseId],
  );
  for (const level of snapshot.levels)
    await db.pool.query(
      `insert into unwash.levels (track_id, ordinal, code, label) values ($1, $2, $3, $4)
       on conflict (track_id, ordinal) do update set code = excluded.code, label = excluded.label`,
      [fixture.simplified, level.ordinal, level.code, level.label],
    );
  const runtime = new Pool({
    ...db.connection,
    options: '-c role=unwash_api',
  });

  async function seedLearner(
    clerkId: string,
    timezone: string | null = 'America/Los_Angeles',
    withProfile = true,
  ) {
    const learner = v7();
    await db.pool.query(
      "insert into unwash.users (id, clerk_user_id, timezone, onboarding_status) values ($1, $2, $3, 'completed')",
      [learner, clerkId, timezone],
    );
    if (withProfile)
      await db.pool.query(
        `insert into unwash.learning_profiles (user_id, track_id, pronunciation_system, start_level_ordinal, target_level_ordinal,
           daily_bundle_size, placement_algorithm_version, placement_locked_at, learning_started_at)
         values ($1, $2, 'pinyin', 1, 2, 5, 'test', '2026-01-01', '2026-01-01')`,
        [learner, fixture.simplified],
      );
    return learner;
  }

  return {
    pool: db.pool,
    database: drizzle(runtime),
    characterIds: snapshot.characters.map(({ id }) => id),
    releaseId,
    seedLearner,
    async close() {
      await runtime.end();
      await db.close();
    },
  };
}
