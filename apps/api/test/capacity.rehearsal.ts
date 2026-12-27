import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { compileRelease } from '../scripts/curriculum/compile';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { runRetention } from '../scripts/retention';
import { createApp } from '../src/app';
import { maxConnections } from '../src/database/client';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

if (!testDatabaseUrl)
  throw new Error(
    'Set TEST_DATABASE_URL to disposable loopback PostgreSQL 17.',
  );

const dayMs = 86_400_000;
const saturday = new Date();
saturday.setUTCDate(saturday.getUTCDate() + ((13 - saturday.getUTCDay()) % 7));
saturday.setUTCHours(12, 0, 0, 0);
const date = (offset: number) => new Date(saturday.getTime() + offset * dayMs);
const week = date(-5).toISOString().slice(0, 10);
const sunday = date(1);
const track = fixture.simplified;
const curriculum = fileURLToPath(
  new URL('../../../curriculum/', import.meta.url),
);
const reviewed = await compileRelease(
  curriculum,
  join(curriculum, 'releases/mandarin-simplified/s04-transit-v1'),
);
const { snapshot, hash } = reviewed;
const release = snapshot.release.releaseId;
const ordered = snapshot.characters
  .slice()
  .sort((a, b) => a.rank - b.rank)
  .map(({ id }) => id);

type Learner = { id: string; subject: string; pace: 5 | 10 };
const learners = Array.from({ length: 36 }, (_, index): Learner => ({
  id: v7(),
  subject: 'capacity-fixture-' + index,
  pace: index % 2 ? 10 : 5,
}));

async function seed(pool: Pool) {
  await seedFoundation(pool);
  for (const { ordinal, code, label } of snapshot.levels)
    await pool.query(
      `
      insert into unwash.levels (track_id, ordinal, code, label) values ($1, $2, $3, $4)
      on conflict (track_id, ordinal) do update set code = excluded.code, label = excluded.label
    `,
      [track, ordinal, code, label],
    );
  await pool.query(
    `
    insert into unwash.curriculum_releases (id, track_id, version, snapshot, content_hash, publication_evidence)
    values ($1, $2, $3, $4, $5, jsonb_build_object('candidateHash', $5::text,
      'reportHash', repeat('b', 64), 'reviewer', 'synthetic-rehearsal'))
  `,
    [release, track, snapshot.release.version, snapshot, hash],
  );
  await pool.query(
    'insert into unwash.active_curriculum_releases (track_id, release_id) values ($1, $2)',
    [track, release],
  );
  for (const { id, subject, pace } of learners) {
    await pool.query(
      "insert into unwash.users (id, clerk_user_id, timezone, onboarding_status) values ($1, $2, 'UTC', 'completed')",
      [id, subject],
    );
    await pool.query(
      `
      insert into unwash.learning_profiles (user_id, track_id, pronunciation_system, start_level_ordinal,
        target_level_ordinal, daily_bundle_size, placement_algorithm_version, placement_locked_at, learning_started_at)
      values ($1, $2, 'pinyin', 1, 3, $3, 'test', $4, $4)
    `,
      [id, track, pace, date(-42)],
    );
    await pool.query(
      `
      insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
      select $1, $2, char, 'learned', 0 from unnest($3::text[]) char
    `,
      [id, track, ordered.slice(0, 5 * pace)],
    );
    for (let day = 0; day < 5; day++) {
      const lessonId = v7();
      const instant = date(day - 5);
      await pool.query(
        `
        insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id,
          assigned_at, completed_at, current_section, checkpoint_revision)
        values ($1, $2, $3, 'UTC', $4, $5, $6, $6, 'read', $7)
      `,
        [
          lessonId,
          id,
          instant.toISOString().slice(0, 10),
          track,
          release,
          instant,
          v7(),
        ],
      );
      await pool.query(
        `
        insert into unwash.lesson_items (lesson_id, position, character_id)
        select $1, position, char from unnest($2::text[]) with ordinality as item(char, position)
      `,
        [lessonId, ordered.slice(day * pace, (day + 1) * pace)],
      );
      await pool.query(
        `
        insert into unwash.learning_events (lesson_id, character_id, kind, occurred_at)
        select lesson_id, character_id, 'character_learned', $2
        from unwash.lesson_items where lesson_id = $1
      `,
        [lessonId, instant],
      );
    }
  }
}

async function attemptsSize(pool: Pool) {
  const {
    rows: [row],
  } = await pool.query<{ bytes: number; count: number }>(`
    select pg_total_relation_size('unwash.practice_attempts')::float8 as bytes,
      count(*)::int from unwash.practice_attempts
  `);
  return row!;
}

async function seedPracticeHistory(pool: Pool) {
  // Model the previous 35 days at two passes/day, growing from one daily
  // bundle on Monday to six on Saturday and Sunday.
  await pool.query(
    `
    with pass_days as (
      select p.user_id, day.at,
        least(extract(isodow from day.at at time zone 'UTC')::int, 6) * p.daily_bundle_size as cards
      from unwash.learning_profiles p
      cross join generate_series($1::timestamptz - interval '35 days',
        $1::timestamptz - interval '1 day', interval '1 day') day(at)
      cross join generate_series(1, 2)
      where p.user_id = any($2::uuid[])
    ), batches as materialized (
      select user_id, at, cards, card_offset, gen_random_uuid() as pass
      from pass_days cross join lateral generate_series(0, cards - 1, 10) card_offset
    )
    insert into unwash.practice_attempts
      (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
    select user_id, pass, slot, $3, ($4::text[])[card_offset + slot], 'today', 'got_it', at
    from batches cross join lateral generate_series(1, least(10, cards - card_offset)) slot
  `,
    [saturday, learners.map(({ id }) => id), track, ordered],
  );
}

type Sample = { ms: number; bytes: number };
type Lesson = {
  lesson: { id: string; revision: string | null };
  items: unknown[];
};
type Deck = {
  week: string;
  periodId: string | null;
  cards: { characterId: string }[];
};

function summarize(samples: Sample[]) {
  const ordered = samples.map(({ ms }) => ms).sort((a, b) => a - b);
  return {
    requests: samples.length,
    p95Ms: Math.round(ordered[Math.ceil(ordered.length * 0.95) - 1]!),
    responseBytes: samples.reduce((sum, { bytes }) => sum + bytes, 0),
  };
}

const db = await disposableDatabase();
const pool = new Pool({
  ...db.connection,
  options: '-c role=unwash_api',
  max: maxConnections,
});
try {
  await runMigrations(db.connection, await loadMigrations());
  await seed(db.pool);
  const beforeHistory = await attemptsSize(db.pool);
  await seedPracticeHistory(db.pool);
  const history = await attemptsSize(db.pool);
  const dbSize = (
    await db.pool.query<{ bytes: number }>(
      'select pg_database_size(current_database())::float8 as bytes',
    )
  ).rows[0]!.bytes;

  const database = drizzle(pool);
  const makeApp = (instant: Date) =>
    createApp({
      database: () => database,
      clock: () => instant,
      verifyAuth: async (request) => {
        const subject = request.headers
          .get('authorization')
          ?.slice('Bearer '.length);
        return subject &&
          learners.some((learner) => learner.subject === subject)
          ? { subject }
          : null;
      },
    });
  const lessonApp = makeApp(saturday);
  const sundayApp = makeApp(sunday);
  const bindings = {
    APP_ENV: 'local',
    CLERK_AUTHORIZED_PARTIES: 'http://127.0.0.1:5173',
    CLERK_PUBLISHABLE_KEY: 'pk_test_capacity',
    CLERK_SECRET_KEY: 'sk_test_capacity',
    DATABASE_URL: db.url,
  };
  async function exercise({ subject, pace }: Learner) {
    async function call<Result>(
      procedure: string,
      app: ReturnType<typeof makeApp>,
      samples: Sample[],
      command?: object,
      query?: object,
    ) {
      const start = performance.now();
      const response = await app.request(
        '/api/trpc/' +
          procedure +
          (query
            ? '?' + new URLSearchParams({ input: JSON.stringify(query) })
            : ''),
        {
          headers: {
            authorization: 'Bearer ' + subject,
            ...(command && { 'content-type': 'application/json' }),
          },
          ...(command && { method: 'POST', body: JSON.stringify(command) }),
        },
        bindings,
      );
      const body = await response.text();
      assert.equal(response.status, 200, procedure + ': ' + body);
      samples.push({
        ms: performance.now() - start,
        bytes: Buffer.byteLength(body),
      });
      return (JSON.parse(body) as { result: { data: Result } }).result.data;
    }
    const saturdaySamples: Sample[] = [];
    const sundaySamples: Sample[] = [];
    await call('onboarding.getState', lessonApp, saturdaySamples);
    await call('home.getDashboard', lessonApp, saturdaySamples);
    let lesson = await call<Lesson>(
      'lesson.getToday',
      lessonApp,
      saturdaySamples,
      { operationId: v7() },
    );
    assert.equal(lesson.items.length, pace);
    for (const action of [
      'complete_warmup',
      'complete_learn',
      'complete_review',
    ]) {
      await call('lesson.moveCheckpoint', lessonApp, saturdaySamples, {
        operationId: v7(),
        lessonId: lesson.lesson.id,
        revision: lesson.lesson.revision,
        action,
      });
      lesson = await call<Lesson>(
        'lesson.getSession',
        lessonApp,
        saturdaySamples,
        undefined,
        { lessonId: lesson.lesson.id },
      );
    }
    await call('lesson.completeContextReading', lessonApp, saturdaySamples, {
      operationId: v7(),
      lessonId: lesson.lesson.id,
      revision: lesson.lesson.revision,
      unknown: [],
    });
    await call('lesson.getSession', lessonApp, saturdaySamples, undefined, {
      lessonId: lesson.lesson.id,
    });
    await call('home.getDashboard', lessonApp, saturdaySamples);
    const deck = await call<Deck>(
      'practice.getWeekDeck',
      lessonApp,
      saturdaySamples,
    );
    assert.equal(deck.cards.length, 6 * pace);
    for (let pass = 0; pass < 2; pass++) {
      for (let start = 0; start < deck.cards.length; start += 10) {
        await call('practice.recordPass', lessonApp, saturdaySamples, {
          operationId: v7(),
          week: deck.week,
          periodId: deck.periodId,
          attempts: deck.cards
            .slice(start, start + 10)
            .map(({ characterId }) => ({ characterId, result: 'got_it' })),
        });
      }
    }
    await call('onboarding.getState', sundayApp, sundaySamples);
    await call('home.getDashboard', sundayApp, sundaySamples);
    const review = await call<Deck>(
      'weekly.openReview',
      sundayApp,
      sundaySamples,
      {},
    );
    assert.equal(review.cards.length, 6 * pace);
    await call('weekly.completeReview', sundayApp, sundaySamples, {
      operationId: v7(),
      week,
      sendBack: [],
    });
    await call('home.getDashboard', sundayApp, sundaySamples);
    await call('home.getActivityMonth', sundayApp, sundaySamples, undefined, {
      month: sunday.toISOString().slice(0, 7),
    });
    await call('weekly.getReport', sundayApp, sundaySamples, undefined, {
      week,
    });
    return { pace, saturdaySamples, sundaySamples };
  }

  let offset = 0;
  for (const [concurrency, count] of [
    [1, 4],
    [4, 8],
    [12, 24],
  ] as const) {
    const start = performance.now();
    const cpuStart = process.cpuUsage();
    const results = [];
    const end = offset + count;
    for (; offset < end; offset += concurrency)
      results.push(
        ...(await Promise.all(
          learners.slice(offset, offset + concurrency).map(exercise),
        )),
      );
    const cpu = process.cpuUsage(cpuStart);
    const saturdaySamples = results.flatMap((item) => item.saturdaySamples);
    const sundaySamples = results.flatMap((item) => item.sundaySamples);
    console.log(
      JSON.stringify({
        concurrency,
        learners: count,
        wallMs: Math.round(performance.now() - start),
        appCpuMs: Math.round((cpu.user + cpu.system) / 1000),
        saturday: summarize(saturdaySamples),
        sunday: summarize(sundaySamples),
        peakSaturdayRequests: Math.max(
          ...results.map((item) => item.saturdaySamples.length),
        ),
        saturdayRequestsByPace: Object.fromEntries(
          results.map((item) => [item.pace, item.saturdaySamples.length]),
        ),
      }),
    );
  }
  const bytesPerAttempt = (history.bytes - beforeHistory.bytes) / history.count;
  const legacyFixtureBytes = (
    await db.pool.query<{ bytes: number }>(
      "select sum(pg_total_relation_size(c.oid))::float8 as bytes from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'unwash' and c.relkind = 'r' and c.relname <> 'practice_attempts'",
    )
  ).rows[0]!.bytes;
  // Add an explicitly expired backlog after measuring steady-state storage.
  await db.pool.query(
    `
    with inactive_passes as materialized (
      select id, gen_random_uuid() as pass from unwash.users where id = any($1::uuid[])
    )
    insert into unwash.practice_attempts
      (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
    select id, pass, position, $2, ($3::text[])[position], 'today', 'got_it',
      statement_timestamp() - interval '36 days'
    from inactive_passes cross join generate_series(1, 60) position
  `,
    [learners.map(({ id }) => id), track, ordered],
  );
  const cleanupStarted = performance.now();
  const cleanupBatches: number[] = [];
  for (let pass = 0; pass < 12; pass++) {
    const result = await runRetention(db.pool, true);
    const count = result.find(
      ({ table }) => table === 'practice_attempts',
    )!.count;
    if (count === 0) break;
    cleanupBatches.push(count);
  }
  const backlog = await runRetention(db.pool);
  assert.equal(
    backlog.find(({ table }) => table === 'practice_attempts')?.count,
    0,
  );
  assert(
    cleanupBatches.reduce((sum, count) => sum + count, 0) >=
      learners.length * 60,
  );
  console.log(
    JSON.stringify({
      history,
      databaseBytesBeforeTraffic: dbSize,
      otherUnwashTableBytesAfterTraffic: legacyFixtureBytes,
      bytesPerAttempt: Math.round(bytesPerAttempt),
      projectedPracticeOnlyMBAt1000: {
        five: Math.round((bytesPerAttempt * 1350 * 1000) / 1_000_000),
        mixed: Math.round((bytesPerAttempt * 2025 * 1000) / 1_000_000),
        ten: Math.round((bytesPerAttempt * 2700 * 1000) / 1_000_000),
      },
      expiredPracticeBatches: cleanupBatches,
      retentionMs: Math.round(performance.now() - cleanupStarted),
    }),
  );
} finally {
  await pool.end();
  await db.close();
}
