import { serve } from '@hono/node-server';
import { drizzle } from 'drizzle-orm/node-postgres';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { compileRelease } from '../scripts/curriculum/compile';
import { publishRelease } from '../scripts/curriculum/publication';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import { getToday } from '../src/daily-assignment';
import { completeReview, openReview } from '../src/weekly';
import { disposableDatabase, testDatabaseUrl } from './database-fixtures';

if (!testDatabaseUrl)
  throw new Error('Set TEST_DATABASE_URL to disposable PostgreSQL 17.');
const db = await disposableDatabase();
const runtime = new Pool({ ...db.connection, options: '-c role=unwash_api' });
const database = drizzle(runtime);
const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const subjects = new Set<string>();
// The Sunday learners always see the most recent Sunday, whatever today is.
const sundaySubjects = new Set(['sunday', 'sunday-empty', 'history']);
const sunday = new Date();
sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay());
sunday.setUTCHours(12, 0, 0, 0);
const beforeSunday = (days: number) =>
  new Date(sunday.getTime() - days * 86_400_000).toISOString();

/** A Monday lesson with two new characters and one marked Already Know. */
async function seedWeek(
  learner: string,
  trackId: string,
  snapshot: Awaited<ReturnType<typeof compileRelease>>['snapshot'],
) {
  const { releaseId } = snapshot.release;
  const milestone = snapshot.milestones[0]!;
  const characters = milestone.characterIds.slice(0, 3);
  const lessonId = v7();
  const monday = beforeSunday(6);
  await db.pool.query(
    `insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id,
       assigned_at, completed_at, current_section, checkpoint_revision)
     values ($1, $2, $3, 'UTC', $4, $5, $6, $6, 'read', $7)`,
    [lessonId, learner, monday.slice(0, 10), trackId, releaseId, monday, v7()],
  );
  await db.pool.query(
    `insert into unwash.lesson_items (lesson_id, position, character_id)
     select $1, place, id from unnest($2::text[]) with ordinality as item(id, place)`,
    [lessonId, characters],
  );
  await db.pool.query(
    `insert into unwash.learning_events (lesson_id, character_id, kind, occurred_at)
     select $1, id, case when place = 3 then 'marked_already_known' else 'character_learned' end, $3
     from unnest($2::text[]) with ordinality as item(id, place) order by place`,
    [lessonId, characters, monday],
  );
  await db.pool.query(
    `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
     select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
    [learner, trackId, characters],
  );
  await db.pool.query(
    'insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved) values ($1, $2, $3, $4, true)',
    [learner, trackId, releaseId, v7()],
  );
  await db.pool.query(
    'insert into unwash.user_milestone_priorities (user_id, milestone_id, rank) values ($1, $2, 1)',
    [learner, milestone.id],
  );
}

async function seed() {
  await runMigrations(db.connection, await loadMigrations());
  const releases = {
    'mandarin-simplified': {
      candidateHash:
        'c673fcefb69448e8df8dd2360c22f43bc57408c67a750335d80a0d9d65175523',
      reportHash:
        '188506e562ab9ef8bc6cf55e7dd44a9c9b1cab1d98a90408ce7cf07f4a0747d9',
    },
    'mandarin-traditional': {
      candidateHash:
        'dc31623888eb25e539658f873a1f79cf6ceedf9f5ee0f54f6814595b73794de9',
      reportHash:
        'b54b0161956607d1ba8ec5c1a8ce841fbcff17556e308eb7f632373581388300',
    },
  };
  for (const [track, hashes] of Object.entries(releases)) {
    const release = await compileRelease(
      root,
      join(root, 'releases', track, 's04-transit-v1'),
    );
    // The owner-approved hashes are recorded in docs/evidence/s04/verification.md.
    await publishRelease(
      db.pool,
      release,
      {
        ...hashes,
        reviewer: 'project-owner',
        reviewedAt: '2026-12-24T22:58:02Z',
        compilerVersion: 1,
        parentHash: null,
        expectedActiveReleaseId: null,
        activate: true,
      },
      join(root, 'media'),
    );
    const {
      rows: [trackRow],
    } = await db.pool.query<{ id: string }>(
      'select id from unwash.tracks where code = $1',
      [track],
    );
    const traditional = track === 'mandarin-traditional';
    for (const subject of traditional
      ? ['traditional', 'exhausted', 'review-ten']
      : [
          'simplified',
          'review-five',
          'context',
          'achievement',
          'practice',
          'library',
          ...sundaySubjects,
        ]) {
      subjects.add(subject);
      const learner = v7();
      await db.pool.query(
        "insert into unwash.users (id, clerk_user_id, timezone, onboarding_status) values ($1, $2, 'UTC', 'completed')",
        [learner, subject],
      );
      await db.pool.query(
        `insert into unwash.learning_profiles (user_id, track_id, pronunciation_system,
          start_level_ordinal, target_level_ordinal, daily_bundle_size, placement_algorithm_version,
          placement_locked_at, learning_started_at)
         values ($1, $2, $3, 1, 2, $4, 'test', '2026-03-01', '2026-03-01')`,
        [
          learner,
          trackRow!.id,
          traditional ? 'zhuyin' : 'pinyin',
          subject === 'review-ten' ? 10 : 5,
        ],
      );
      if (sundaySubjects.has(subject)) {
        if (subject !== 'sunday-empty')
          await seedWeek(learner, trackRow!.id, release.snapshot);
        if (subject === 'history') {
          await openReview(database, learner, () => sunday);
          await completeReview(
            database,
            learner,
            {
              operationId: v7(),
              week: beforeSunday(6).slice(0, 10),
              sendBack: [],
            },
            () => sunday,
          );
        }
        continue;
      }
      if (subject === 'exhausted' || subject === 'library') {
        await db.pool.query(
          `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
           select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
          [
            learner,
            trackRow!.id,
            release.snapshot.characters
              .filter(({ id }) => id !== 'han-5152')
              .map(({ id }) => id),
          ],
        );
      }
      if (['context', 'achievement', 'practice'].includes(subject)) {
        const known = release.snapshot.week?.knownCharacterIds ?? [];
        const milestone = release.snapshot.milestones[0]!;
        const starting =
          subject === 'achievement'
            ? [...new Set([...known, ...milestone.characterIds.slice(5)])]
            : known;
        await db.pool.query(
          `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
           select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
          [learner, trackRow!.id, starting],
        );
        if (subject === 'achievement') {
          await db.pool.query(
            'insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved) values ($1, $2, $3, $4, true)',
            [learner, trackRow!.id, release.snapshot.release.releaseId, v7()],
          );
          await db.pool.query(
            'insert into unwash.user_milestone_priorities (user_id, milestone_id, rank) values ($1, $2, 1)',
            [learner, milestone.id],
          );
        }
      }
      await getToday(
        database,
        learner,
        { operationId: v7() },
        () => new Date('2026-03-07T12:00:00Z'),
      );
      // Seed the assigned lesson on today's UTC date even if the test runs on Sunday.
      await db.pool.query(
        "update unwash.lesson_instances set local_date = (now() at time zone 'UTC')::date where user_id = $1",
        [learner],
      );
    }
  }
}

try {
  await seed();
} catch (error) {
  await runtime.end();
  await db.close();
  throw error;
}

const subjectOf = (request: Request) =>
  request.headers.get('authorization')?.replace(/^Bearer /u, '');
const dependencies = {
  database: () => database,
  verifyAuth: async (request: Request) => {
    const subject = subjectOf(request);
    return subject && subjects.has(subject) ? { subject } : null;
  },
};
const app = createApp(dependencies);
const sundayApp = createApp({ ...dependencies, clock: () => sunday });
const server = serve({
  hostname: '127.0.0.1',
  port: Number(process.env.P3_BROWSER_API_PORT ?? '8787'),
  fetch: (request) =>
    (sundaySubjects.has(subjectOf(request) ?? '') ? sundayApp : app).fetch(
      request,
      {
        APP_ENV: 'local',
        CLERK_AUTHORIZED_PARTIES: 'http://127.0.0.1:5182',
        CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
        CLERK_SECRET_KEY: 'sk_test_fixture',
        DATABASE_URL: 'postgresql://fixture.invalid/unwash',
      },
    ),
});
async function stop() {
  server.close();
  await runtime.end();
  await db.close();
}
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
