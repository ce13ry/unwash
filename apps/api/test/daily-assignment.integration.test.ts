import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compileRelease } from '../scripts/curriculum/compile';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import type { getDatabase } from '../src/database/client';
import {
  getDashboard,
  getToday,
  setInitialTimezone,
} from '../src/daily-assignment';
import { isNamedTimezone, readLearningDay } from '../src/learning-day';
import type { getLessonSession } from '../src/lesson-session';
import { getWeekDeck } from '../src/practice';
import { getSettings, reorderMilestones } from '../src/settings';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const at = (instant: string) => () => new Date(instant);
const saturday = at('2026-03-08T07:59:59Z');
const sunday = at('2026-03-08T08:00:00Z');
const monday = at('2026-03-09T07:00:00Z');
const userId = fixture.learner;
const subject = 'user_fixture_one';
const zone = 'America/Los_Angeles';

it.each(['UTC', 'America/Los_Angeles', 'Asia/Kathmandu', 'Etc/GMT+8'])(
  'recognizes named time zone %s',
  (value) => {
    expect(isNamedTimezone(value)).toBe(true);
  },
);

it.each(['+05:45', '-0800', 'Mars/Base', '', ' UTC '])(
  'rejects invalid time zone %s',
  (value) => {
    expect(isNamedTimezone(value)).toBe(false);
  },
);

describe.runIf(Boolean(testDatabaseUrl))('P2-A Home and assignments', () => {
  let db: Awaited<ReturnType<typeof disposableDatabase>>;
  let runtime: Pool;
  let database: ReturnType<typeof getDatabase>;
  let app: ReturnType<typeof createApp>;
  let reviewed: Awaited<ReturnType<typeof compileRelease>>;
  const bindings = {
    APP_ENV: 'local',
    CLERK_AUTHORIZED_PARTIES: 'http://localhost:5173',
    CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
    CLERK_SECRET_KEY: 'sk_test_fixture',
    DATABASE_URL: 'postgresql://fixture.invalid/unwash',
  };
  function call(procedure: string, input?: object, auth = subject) {
    return app.request(
      '/api/trpc/' + procedure,
      {
        headers: {
          authorization: auth,
          ...(input ? { 'content-type': 'application/json' } : {}),
        },
        ...(input ? { method: 'POST', body: JSON.stringify(input) } : {}),
      },
      bindings,
    );
  }

  async function insertRelease(
    snapshot: typeof reviewed.snapshot,
    hash: string,
  ) {
    const { releaseId, version } = snapshot.release;
    await db.pool.query(
      `insert into unwash.curriculum_releases (id, track_id, version, snapshot, content_hash, publication_evidence)
       values ($1, $2, $3, $4, $5, jsonb_build_object('candidateHash', $5::text, 'reportHash', repeat('b', 64), 'reviewer', 'local-test-fixture'))`,
      [releaseId, fixture.simplified, version, snapshot, hash],
    );
    return releaseId;
  }

  async function activate(releaseId: string) {
    await db.pool.query(
      `insert into unwash.active_curriculum_releases (track_id, release_id) values ($1, $2)
       on conflict (track_id) do update set release_id = excluded.release_id`,
      [fixture.simplified, releaseId],
    );
  }

  async function seedCompletedLearner(clerkId: string, startLevel = 1) {
    const learner = v7();
    await db.pool.query(
      "insert into unwash.users (id, clerk_user_id, timezone, onboarding_status) values ($1, $2, $3, 'completed')",
      [learner, clerkId, zone],
    );
    await db.pool.query(
      `insert into unwash.learning_profiles (user_id, track_id, pronunciation_system, start_level_ordinal, target_level_ordinal, daily_bundle_size,
        placement_algorithm_version, placement_locked_at, learning_started_at)
        select $1, track_id, pronunciation_system, $3, target_level_ordinal, daily_bundle_size,
          placement_algorithm_version, placement_locked_at, learning_started_at
        from unwash.learning_profiles where user_id = $2`,
      [learner, userId, startLevel],
    );
    return learner;
  }

  /** Completes a lesson as if every character had been learned. */
  async function finish(learner: string, lessonId: string, instant: string) {
    await db.pool.query(
      'update unwash.lesson_instances set assigned_at = $2, completed_at = $2 where id = $1',
      [lessonId, instant],
    );
    await db.pool.query(
      `update unwash.user_characters set state = 'learned' where user_id = $1
         and character_id in (select character_id from unwash.lesson_items where lesson_id = $2)`,
      [learner, lessonId],
    );
  }

  /** Adds a lesson directly. Without a completion time it stays unfinished. */
  async function seedLesson(
    learner: string,
    localDate: string,
    completedAt: string | null,
    characterIds: string[],
    releaseId = reviewed.snapshot.release.releaseId,
  ) {
    const lessonId = v7();
    await db.pool.query(
      `insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at)
       values ($1, $2, $3, $4, $5, $6, now())`,
      [lessonId, learner, localDate, zone, fixture.simplified, releaseId],
    );
    await db.pool.query(
      `insert into unwash.lesson_items (lesson_id, position, character_id)
       select $1, place, id from unnest($2::text[]) with ordinality as item(id, place)`,
      [lessonId, characterIds],
    );
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'assigned', 0 from unnest($3::text[]) as id
       on conflict (user_id, track_id, character_id) do update set state = 'assigned'`,
      [learner, fixture.simplified, characterIds],
    );
    if (completedAt) await finish(learner, lessonId, completedAt);
    return lessonId;
  }

  beforeAll(async () => {
    db = await disposableDatabase();
    await runMigrations(db.connection, await loadMigrations());
    await seedFoundation(db.pool);
    reviewed = await compileRelease(
      root,
      join(root, 'releases', 'mandarin-simplified', 's04-transit-v1'),
    );
    await insertRelease(reviewed.snapshot, reviewed.hash);
    for (const level of reviewed.snapshot.levels) {
      await db.pool.query(
        `insert into unwash.levels (track_id, ordinal, code, label) values ($1, $2, $3, $4)
         on conflict (track_id, ordinal) do update set code = excluded.code, label = excluded.label`,
        [fixture.simplified, level.ordinal, level.code, level.label],
      );
    }
    await db.pool.query(
      `update unwash.learning_profiles set start_level_ordinal = 1, target_level_ordinal = 2,
        placement_algorithm_version = 'test', placement_locked_at = '2026-03-02T08:00Z',
        learning_started_at = '2026-03-02T08:00Z' where user_id = $1`,
      [userId],
    );
    await db.pool.query(
      "update unwash.users set onboarding_status = 'completed' where id = $1",
      [userId],
    );
    runtime = new Pool({ ...db.connection, options: '-c role=unwash_api' });
    database = drizzle(runtime);
    app = createApp({
      database: () => database,
      verifyAuth: async (request) => {
        const auth = request.headers.get('authorization');
        return auth ? { subject: auth } : null;
      },
    });
  });

  afterAll(async () => {
    await runtime?.end();
    await db?.close();
  });

  it('uses the local date and actual next midnight through both DST changes', async () => {
    const dates = [
      ['2026-03-08T07:59:59Z', '2026-03-07', 6, '2026-03-08T08:00:00.000Z'],
      ['2026-03-08T08:00:00Z', '2026-03-08', 7, '2026-03-09T07:00:00.000Z'],
      ['2026-11-01T07:00:00Z', '2026-11-01', 7, '2026-11-02T08:00:00.000Z'],
      ['2026-11-01T09:30:00Z', '2026-11-01', 7, '2026-11-02T08:00:00.000Z'],
      ['2026-11-01T03:59:59Z', '2026-10-31', 6, '2026-11-01T04:00:00.000Z'],
    ] as const;
    for (const [instant, localDate, weekday, nextUnlock] of dates) {
      const timezone = instant.endsWith('03:59:59Z') ? 'America/Havana' : zone;
      const day = await readLearningDay(
        database,
        timezone,
        at('2026-03-02T08:00Z')(),
        at(instant)(),
      );
      expect(day).toMatchObject({ localDate, weekday, nextUnlock });
      expect(day.week).toHaveLength(7);
      expect(day.week[weekday - 1]?.date).toBe(localDate);
    }
  });

  it('keeps the query read-only and gates assignment and timezone initialization', async () => {
    for (const procedure of [
      'home.getDashboard',
      'lesson.getToday',
      'home.setInitialTimezone',
    ]) {
      const input =
        procedure === 'home.getDashboard'
          ? undefined
          : procedure === 'lesson.getToday'
            ? { operationId: v7() }
            : { timezone: zone, operationId: v7() };
      expect((await call(procedure, input, '')).status).toBe(401);
      expect(
        (await call(procedure, input, 'user_fixture_deleted')).status,
      ).toBe(401);
      expect((await call(procedure, input, 'user_fixture_two')).status).toBe(
        409,
      );
      expect(
        (await call(procedure, input, 'user_missing_p2_account')).status,
      ).toBe(409);
    }
    const response = await call('home.getDashboard');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      result: { data: { action: 'timezone_required' } },
    });
    expect((await call('lesson.getToday')).status).toBe(405);
    expect(
      (
        await call('lesson.getToday', {
          operationId: v7(),
          date: '2026-03-08',
          userId,
          timezone: 'UTC',
        })
      ).status,
    ).toBe(400);
    expect(
      (await call('lesson.getToday', { operationId: 'arbitrary-key' })).status,
    ).toBe(400);
    expect(
      (
        await call('home.setInitialTimezone', {
          operationId: v7(),
          timezone: '+04:00',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await db.pool.query('select timezone from unwash.users where id = $1', [
          userId,
        ])
      ).rows,
    ).toEqual([{ timezone: null }]);
    expect(
      (
        await db.pool.query(
          "select * from unwash.users where clerk_user_id = 'user_missing_p2_account'",
        )
      ).rowCount,
    ).toBe(0);
    expect(
      await getToday(database, userId, { operationId: v7() }, saturday),
    ).toEqual({ action: 'timezone_required' });
    const zones = await Promise.all([
      setInitialTimezone(database, userId, {
        operationId: v7(),
        timezone: zone,
      }),
      setInitialTimezone(database, userId, {
        operationId: v7(),
        timezone: 'Asia/Tokyo',
      }),
    ]);
    expect(zones[1]).toEqual(zones[0]);
    const confirmed = await setInitialTimezone(database, userId, {
      operationId: v7(),
      timezone: 'UTC',
    });
    expect(confirmed).toEqual(zones[0]);
    await db.pool.query('update unwash.users set timezone = $1 where id = $2', [
      zone,
      userId,
    ]);
    expect((await getDashboard(database, userId, saturday)).action).toBe(
      'unavailable',
    );
    expect(
      await getToday(database, userId, { operationId: v7() }, saturday),
    ).toEqual({ action: 'unavailable' });
    expect(
      (await db.pool.query('select * from unwash.lesson_instances')).rowCount,
    ).toBe(0);
  });

  it('pins the reviewed fixture, serializes tabs, and replays the original assignment across midnight', async () => {
    const releaseId = reviewed.snapshot.release.releaseId;
    await setInitialTimezone(database, userId, {
      operationId: v7(),
      timezone: zone,
    });
    await activate(releaseId);
    expect(await getDashboard(database, userId, saturday)).toMatchObject({
      action: 'start',
      progress: { learned: 0 },
    });
    const request = { operationId: v7() };
    const open = () => getToday(database, userId, request, saturday);
    const concurrent = await Promise.all([
      open(),
      open(),
      getToday(database, userId, { operationId: v7() }, saturday),
    ]);
    const lesson = concurrent[0];
    expect(lesson).toMatchObject({
      action: 'lesson',
      lesson: { releaseId, localDate: '2026-03-07', timezone: zone },
    });
    if (lesson?.action !== 'lesson')
      throw new Error('Expected Saturday assignment.');
    expect(concurrent).toEqual([lesson, lesson, lesson]);
    expect(lesson.items).toHaveLength(5);
    const inRange = new Set(
      reviewed.snapshot.characters
        .filter(({ level }) => ['hsk-1', 'hsk-2'].includes(level))
        .map(({ id }) => id),
    );
    expect(
      lesson.items.every(({ characterId }) => inRange.has(characterId)),
    ).toBe(true);
    expect(
      (await db.pool.query('select * from unwash.learning_events')).rowCount,
    ).toBe(5);
    expect(
      (await db.pool.query('select * from unwash.lesson_instances')).rowCount,
    ).toBe(1);
    await expect(
      runtime.query('update unwash.lesson_items set position = 10'),
    ).rejects.toMatchObject({ code: '42501' });
    expect((await getDashboard(database, userId, saturday)).action).toBe(
      'resume',
    );
    expect((await getDashboard(database, userId, sunday)).action).toBe('start');
    expect(await getToday(database, userId, request, sunday)).toEqual(lesson);

    const later = structuredClone(reviewed.snapshot);
    later.release = {
      ...later.release,
      releaseId: v7(),
      version: 'test-switch.1',
    };
    const chosen = [...inRange].filter(
      (id) => !lesson.items.some(({ characterId }) => id === characterId),
    );
    expect(chosen.length).toBeGreaterThanOrEqual(2);
    const [lowerRank, higherRank] = chosen.slice(-2) as [string, string];
    const original = later.milestones[0]!;
    later.milestones = [
      { ...original, id: 'first', characterIds: [higherRank] },
      { ...original, id: 'second', characterIds: [lowerRank] },
    ];
    const laterRelease = await insertRelease(later, 'c'.repeat(64));
    await activate(laterRelease);
    await db.pool.query(
      'insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved) values ($1, $2, $3, $4, true)',
      [userId, fixture.simplified, releaseId, v7()],
    );
    await db.pool.query(
      "insert into unwash.user_milestone_priorities values ($1, 'first', 1), ($1, 'second', 2)",
      [userId],
    );
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, case when id = $3 then 'queued' else 'learned' end, case when id = $3 then 1 else 0 end
       from unnest($4::text[]) as id`,
      [
        userId,
        fixture.simplified,
        lowerRank,
        chosen.filter((id) => id !== higherRank),
      ],
    );
    expect(await getToday(database, userId, request, monday)).toEqual(lesson);

    await db.pool.query(
      `create function unwash.fail_p2_assignment() returns trigger language plpgsql as $$
       begin raise exception 'test rollback'; end $$;
       create trigger fail_p2_assignment before insert on unwash.learning_events for each row execute function unwash.fail_p2_assignment()`,
    );
    const next = { operationId: v7() };
    try {
      await expect(getToday(database, userId, next, monday)).rejects.toThrow(
        /insert into unwash.learning_events/,
      );
      expect(
        (await db.pool.query('select * from unwash.lesson_instances')).rowCount,
      ).toBe(1);
      expect(
        (
          await db.pool.query(
            'select * from unwash.operation_idempotency where operation_id = $1',
            [next.operationId],
          )
        ).rowCount,
      ).toBe(0);
    } finally {
      await db.pool.query(
        'drop trigger fail_p2_assignment on unwash.learning_events',
      );
    }
    const short = await getToday(database, userId, next, monday);
    expect(short).toMatchObject({
      action: 'lesson',
      lesson: { releaseId: laterRelease, localDate: '2026-03-09' },
      // Both are left, and a sentence can use the later one first.
      items: [
        { characterId: lowerRank, position: 1 },
        { characterId: higherRank, position: 2 },
      ],
    });
    await db.pool.query(
      "update unwash.lesson_instances set completed_at = assigned_at + interval '1 minute' where local_date = '2026-03-09'",
    );
    expect(await getDashboard(database, userId, monday)).toMatchObject({
      action: 'completed',
      week: expect.arrayContaining([
        { date: '2026-03-09', weekday: 1, current: true, state: 'completed' },
      ]),
    });
    expect(
      await getToday(database, userId, { operationId: v7() }, monday),
    ).toMatchObject({
      action: 'lesson',
      lesson: { completed: true },
    });
    const tuesday = at('2026-03-10T07:00:00Z');
    expect((await getDashboard(database, userId, tuesday)).action).toBe(
      'empty',
    );
    expect(
      await getToday(database, userId, { operationId: v7() }, tuesday),
    ).toEqual({ action: 'empty' });
    expect(
      (await db.pool.query('select * from unwash.lesson_instances')).rowCount,
    ).toBe(2);
  });

  it('replays a checkpoint, protects later progress from stale tabs, and rewinds only on confirmation', async () => {
    const checkpointSubject = 'user_checkpoint_fixture';
    const learner = await seedCompletedLearner(checkpointSubject);
    const request = (procedure: string, input?: object) =>
      call(procedure, input, checkpointSubject);
    await activate(reviewed.snapshot.release.releaseId);
    const assignment = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    if (assignment.action !== 'lesson')
      throw new Error('Expected the Saturday lesson.');
    const lessonId = assignment.lesson.id;
    const read =
      'lesson.getSession?' +
      new URLSearchParams({ input: JSON.stringify({ lessonId }) });
    expect((await call(read, undefined, '')).status).toBe(401);
    expect((await call(read, undefined, 'user_fixture_two')).status).toBe(409);
    expect((await call(read)).status).toBe(404);
    expect(
      (
        await request('lesson.moveCheckpoint', {
          operationId: v7(),
          lessonId: v7(),
          revision: null,
          action: 'complete_warmup',
        })
      ).status,
    ).toBe(404);

    const complete = {
      operationId: v7(),
      lessonId,
      revision: null,
      action: 'complete_warmup',
    };
    const expected = {
      result: { data: { section: 'learn', revision: complete.operationId } },
    };
    const [first, retry, stale] = await Promise.all([
      request('lesson.moveCheckpoint', complete),
      request('lesson.moveCheckpoint', complete),
      request('lesson.moveCheckpoint', { ...complete, operationId: v7() }),
    ]);
    expect(await first.json()).toEqual(expected);
    expect(await retry.json()).toEqual(expected);
    expect(stale.status).toBe(409);
    expect(await (await request(read)).json()).toMatchObject({
      result: {
        data: {
          lesson: { section: 'learn', revision: complete.operationId },
          items: assignment.items,
        },
      },
    });

    const revision = v7();
    await db.pool.query(
      "update unwash.lesson_instances set current_section = 'read', checkpoint_revision = $2 where id = $1",
      [lessonId, revision],
    );
    const back = {
      operationId: v7(),
      lessonId,
      revision,
      action: 'back',
      section: 'review',
      confirmed: true,
    };
    expect(
      (await request('lesson.moveCheckpoint', { ...back, confirmed: false }))
        .status,
    ).toBe(400);
    expect(
      (await request('lesson.moveCheckpoint', { ...back, section: 'read' }))
        .status,
    ).toBe(400);
    expect(
      (
        await request('lesson.moveCheckpoint', {
          ...back,
          revision: complete.operationId,
        })
      ).status,
    ).toBe(409);
    expect(await (await request(read)).json()).toMatchObject({
      result: { data: { lesson: { section: 'read' } } },
    });
    expect(
      await (await request('lesson.moveCheckpoint', back)).json(),
    ).toMatchObject({ result: { data: { section: 'review' } } });
    expect(
      await (
        await request('lesson.moveCheckpoint', {
          ...back,
          operationId: v7(),
          revision: back.operationId,
          section: 'learn',
        })
      ).json(),
    ).toMatchObject({ result: { data: { section: 'learn' } } });

    const resumed = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    expect(resumed).toMatchObject({
      lesson: {
        id: lessonId,
        releaseId: assignment.lesson.releaseId,
        section: 'learn',
      },
      items: assignment.items,
    });
    await db.pool.query(
      "update unwash.lesson_instances set completed_at = assigned_at + interval '1 minute' where id = $1",
      [lessonId],
    );
    expect(
      (
        await request('lesson.moveCheckpoint', {
          ...complete,
          operationId: v7(),
        })
      ).status,
    ).toBe(409);
  });

  it('pins unique warmup cards by local date and retries manual re-queues with one effect', async () => {
    const learnerSubject = 'user_warmup_fixture';
    const learner = await seedCompletedLearner(learnerSubject);
    const releaseId = reviewed.snapshot.release.releaseId;
    await activate(releaseId);
    const ids = reviewed.snapshot.characters
      .filter(({ level }) => ['hsk-1', 'hsk-2'].includes(level))
      .sort((a, b) => b.rank - a.rank)
      .slice(0, 6)
      .map(({ id }) => id);
    const [
      older,
      saturdayOnly,
      duplicate,
      alreadyKnown,
      assignedOnly,
      alreadyQueued,
    ] = ids as [string, string, string, string, string, string];
    await db.pool.query(
      `
      insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
      select $1, $2, id, case when id = $3 then 'queued' when id = $4 then 'assigned' else 'learned' end, 0
      from unnest($5::text[]) as id
    `,
      [learner, fixture.simplified, alreadyQueued, assignedOnly, ids],
    );

    async function seedLesson(date: string) {
      const id = v7();
      await db.pool.query(
        `insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at)
        values ($1, $2, $3, $4, $5, $6, ($3::date::timestamp at time zone $4))`,
        [id, learner, date, zone, fixture.simplified, releaseId],
      );
      return id;
    }
    async function event(lessonId: string, id: string, kind: string) {
      await db.pool.query(
        'insert into unwash.learning_events (lesson_id, character_id, kind) values ($1, $2, $3)',
        [lessonId, id, kind],
      );
    }
    await event(await seedLesson('2026-03-06'), older, 'character_learned');
    await event(
      await seedLesson('2026-03-07'),
      saturdayOnly,
      'character_learned',
    );
    const sundaySession = await getToday(
      database,
      learner,
      { operationId: v7() },
      at('2026-03-09T06:59:59Z'),
    );
    if (sundaySession.action !== 'lesson')
      throw new Error('Expected Sunday assignment.');
    expect(sundaySession.lesson.localDate).toBe('2026-03-08');
    expect(sundaySession.warmup.map(({ characterId }) => characterId)).toEqual([
      saturdayOnly,
      older,
    ]);
    const mondaySession = await getToday(
      database,
      learner,
      { operationId: v7() },
      monday,
    );
    if (mondaySession.action !== 'lesson')
      throw new Error('Expected Monday assignment.');
    expect(mondaySession.warmup.map(({ characterId }) => characterId)).toEqual([
      saturdayOnly,
    ]);
    await event(mondaySession.lesson.id, duplicate, 'character_learned');
    await event(mondaySession.lesson.id, alreadyKnown, 'marked_already_known');
    const tuesdayId = await seedLesson('2026-03-10');
    await event(tuesdayId, duplicate, 'marked_already_known');
    await event(tuesdayId, assignedOnly, 'character_assigned');
    await event(tuesdayId, alreadyQueued, 'character_learned');

    const wednesday = at('2026-03-11T07:00Z');
    const daily = await getToday(
      database,
      learner,
      { operationId: v7() },
      wednesday,
    );
    if (daily.action !== 'lesson')
      throw new Error('Expected Wednesday assignment.');
    expect(daily.warmup.map(({ characterId }) => characterId)).toEqual([
      duplicate,
      alreadyKnown,
    ]);
    expect(daily.warmup[0]).toMatchObject({
      glyph: expect.any(String),
      pinyin: expect.any(String),
      zhuyin: expect.any(String),
      audioKey: expect.stringMatching(
        /^pronunciation\/sha256\/[0-9a-f]{64}\.mp3$/u,
      ),
      requeued: false,
    });
    const lessonId = daily.lesson.id;
    const read =
      'lesson.getSession?' +
      new URLSearchParams({ input: JSON.stringify({ lessonId }) });
    const complete = {
      operationId: v7(),
      lessonId,
      action: 'complete_warmup',
      revision: null,
      requeue: [duplicate, alreadyKnown],
    };
    const request = (input: object) =>
      call('lesson.moveCheckpoint', input, learnerSubject);
    expect((await request({ ...complete, requeue: [older] })).status).toBe(400);
    const effects = () =>
      db.pool.query<{ character_id: string }>(
        "select character_id from unwash.learning_events where lesson_id = $1 and kind = 'character_requeued' order by character_id",
        [lessonId],
      );

    await db.pool.query(`
      create function unwash.fail_warmup_checkpoint() returns trigger language plpgsql as $$
      begin raise exception 'test rollback after requeue'; end $$;
      create trigger fail_warmup_checkpoint before update of current_section on unwash.lesson_instances
      for each row execute function unwash.fail_warmup_checkpoint()
    `);
    try {
      expect((await request(complete)).status).toBe(500);
      expect((await effects()).rowCount).toBe(0);
      expect(
        (
          await db.pool.query(
            'select state from unwash.user_characters where user_id = $1 and character_id = $2',
            [learner, duplicate],
          )
        ).rows,
      ).toEqual([{ state: 'learned' }]);
    } finally {
      await db.pool.query(
        'drop trigger fail_warmup_checkpoint on unwash.lesson_instances',
      );
    }
    const [initial, replay] = await Promise.all([
      request(complete),
      request({ ...complete, requeue: [alreadyKnown, duplicate, duplicate] }),
    ]);
    expect(await initial.json()).toEqual({
      result: { data: { section: 'learn', revision: complete.operationId } },
    });
    expect(await replay.json()).toEqual({
      result: { data: { section: 'learn', revision: complete.operationId } },
    });
    expect((await request({ ...complete, requeue: [duplicate] })).status).toBe(
      409,
    );
    const expectedIds = [alreadyKnown, duplicate].sort();
    expect(
      (await effects()).rows.map(({ character_id }) => character_id),
    ).toEqual(expectedIds);

    const back = {
      operationId: v7(),
      lessonId,
      action: 'back',
      confirmed: true,
      section: 'warmup',
      revision: complete.operationId,
    };
    expect((await request(back)).status).toBe(200);
    expect(
      await (await call(read, undefined, learnerSubject)).json(),
    ).toMatchObject({
      result: {
        data: {
          lesson: { section: 'warmup' },
          items: daily.items,
          warmup: [
            { characterId: duplicate, requeued: true },
            { characterId: alreadyKnown, requeued: true },
          ],
        },
      },
    });
    expect(
      (
        await request({
          ...complete,
          operationId: v7(),
          revision: back.operationId,
        })
      ).status,
    ).toBe(200);
    expect((await effects()).rowCount).toBe(2);
    const thursday = await getToday(
      database,
      learner,
      { operationId: v7() },
      at('2026-03-12T07:00Z'),
    );
    if (thursday.action !== 'lesson')
      throw new Error('Expected Thursday assignment.');
    expect(
      thursday.items
        .slice(0, 2)
        .map(({ characterId }) => characterId)
        .sort(),
    ).toEqual(expectedIds);
    expect(
      (
        await db.pool.query(
          'select distinct state, queue_priority from unwash.user_characters where user_id = $1 and character_id = any($2::text[])',
          [learner, expectedIds],
        )
      ).rows,
    ).toEqual([{ state: 'assigned', queue_priority: 0 }]);
  });

  it('marks Already Know once, appends one pinned replacement and preserves the chain after exhaustion', async () => {
    const subject = 'user_teaching_fixture';
    const learner = await seedCompletedLearner(subject);
    const releaseId = reviewed.snapshot.release.releaseId;
    await activate(releaseId);
    const assignment = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    if (assignment.action !== 'lesson')
      throw new Error('Expected an assigned lesson.');

    const { id: lessonId } = assignment.lesson;
    const original = assignment.items.map(({ characterId }) => characterId);
    const candidates = reviewed.snapshot.characters
      .filter(
        ({ id, level }) =>
          !original.includes(id) && ['hsk-1', 'hsk-2'].includes(level),
      )
      .sort((a, b) => a.rank - b.rank);
    const replacementId = candidates.at(-1)!.id;
    const secondReplacementId = candidates[1]!.id;
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, case when id = $3 then 'queued' else 'learned' end,
         case when id = $3 then 1 else 0 end
       from unnest($4::text[]) as id`,
      [
        learner,
        fixture.simplified,
        replacementId,
        [candidates[0]!.id, replacementId],
      ],
    );

    const request = (procedure: string, input?: object) =>
      call(procedure, input, subject);
    const read =
      'lesson.getSession?' +
      new URLSearchParams({ input: JSON.stringify({ lessonId }) });
    const warmup = {
      lessonId,
      operationId: v7(),
      revision: null,
      action: 'complete_warmup',
    };
    expect((await request('lesson.moveCheckpoint', warmup)).status).toBe(200);
    const command = {
      lessonId,
      revision: warmup.operationId,
      operationId: v7(),
      characterId: original[0],
    };
    expect((await call('lesson.markAlreadyKnown', command, '')).status).toBe(
      401,
    );
    expect((await call('lesson.markAlreadyKnown', command)).status).toBe(404);
    expect(
      (
        await request('lesson.markAlreadyKnown', {
          ...command,
          characterId: replacementId,
        })
      ).status,
    ).toBe(400);
    expect(await (await request(read)).json()).toMatchObject({
      result: {
        data: {
          teaching: original.map((characterId) => ({
            characterId,
            audioKey: expect.stringMatching(/^pronunciation\/sha256\//),
          })),
        },
      },
    });

    await db.pool.query(
      'delete from unwash.active_curriculum_releases where track_id = $1',
      [fixture.simplified],
    );
    let skipped: string;
    try {
      await db.pool.query(`
        create function unwash.fail_teaching_revision() returns trigger language plpgsql as $$
        begin raise exception 'test rollback'; end $$;
        create trigger fail_teaching_revision before update of checkpoint_revision on unwash.lesson_instances
        for each row execute function unwash.fail_teaching_revision()
      `);
      try {
        expect((await request('lesson.markAlreadyKnown', command)).status).toBe(
          500,
        );
        expect(
          (
            await db.pool.query(
              'select character_id, state from unwash.user_characters where user_id = $1 and character_id = any($2) order by character_id',
              [learner, [command.characterId, replacementId]],
            )
          ).rows,
        ).toEqual(
          [
            { character_id: command.characterId, state: 'assigned' },
            { character_id: replacementId, state: 'queued' },
          ].sort((a, b) => a.character_id!.localeCompare(b.character_id!)),
        );
      } finally {
        await db.pool.query(
          'drop trigger fail_teaching_revision on unwash.lesson_instances',
        );
      }

      const [first, retry, doubleTap, staleOther] = await Promise.all([
        request('lesson.markAlreadyKnown', command),
        request('lesson.markAlreadyKnown', command),
        request('lesson.markAlreadyKnown', { ...command, operationId: v7() }),
        request('lesson.markAlreadyKnown', {
          ...command,
          operationId: v7(),
          characterId: original[1],
        }),
      ]);
      // Distinct requests may win the scheduling race. The account lock admits
      // only one action for the revision, while matching receipts replay.
      expect(
        [
          first.status,
          retry.status,
          doubleTap.status,
          staleOther.status,
        ].sort(),
      ).toEqual(
        first.status === 200 ? [200, 200, 409, 409] : [200, 409, 409, 409],
      );
      const {
        rows: [effect],
      } = await db.pool.query<{ character_id: string }>(
        "select character_id from unwash.learning_events where lesson_id = $1 and kind = 'marked_already_known'",
        [lessonId],
      );
      skipped = effect!.character_id;
      expect([original[0], original[1]]).toContain(skipped);
      const {
        rows: [current],
      } = await db.pool.query<{ checkpoint_revision: string }>(
        'select checkpoint_revision from unwash.lesson_instances where id = $1',
        [lessonId],
      );
      const mark = (
        characterId: string,
        revision: string,
        operationId = v7(),
      ) =>
        request('lesson.markAlreadyKnown', {
          lessonId,
          revision,
          operationId,
          characterId,
        });
      expect((await mark(skipped, current!.checkpoint_revision)).status).toBe(
        400,
      );
      expect(
        (
          await mark(
            replacementId,
            current!.checkpoint_revision,
            current!.checkpoint_revision,
          )
        ).status,
      ).toBe(409);
      expect(await (await request(read)).json()).toMatchObject({
        result: {
          data: {
            lesson: { releaseId },
            items: [
              ...original.filter((id) => id !== skipped),
              replacementId,
            ].map((characterId) => ({ characterId })),
          },
        },
      });

      // Leave all out-of-range curriculum untouched while exhausting the locked range.
      await db.pool.query(
        `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
         select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id on conflict do nothing`,
        [
          learner,
          fixture.simplified,
          candidates
            .filter(({ id }) => id !== secondReplacementId)
            .map(({ id }) => id),
        ],
      );
      const second = v7();
      expect(
        await (
          await mark(replacementId, current!.checkpoint_revision, second)
        ).json(),
      ).toEqual({ result: { data: { replacementId: secondReplacementId } } });
      const last = v7();
      expect(
        await (await mark(secondReplacementId, second, last)).json(),
      ).toEqual({ result: { data: { replacementId: null } } });
      expect(
        await (await mark(secondReplacementId, second, last)).json(),
      ).toEqual({ result: { data: { replacementId: null } } });
      expect((await mark(secondReplacementId, last)).status).toBe(400);

      const remaining = original
        .filter((id) => id !== skipped)
        .map((characterId) => ({ characterId }));
      const finish = {
        lessonId,
        operationId: v7(),
        revision: last,
        action: 'complete_learn',
      };
      expect(
        (
          await request('lesson.moveCheckpoint', {
            ...finish,
            operationId: v7(),
            revision: command.revision,
          })
        ).status,
      ).toBe(409);
      expect((await request('lesson.moveCheckpoint', finish)).status).toBe(200);
      expect(
        (await mark(remaining[0]!.characterId, finish.operationId)).status,
      ).toBe(409);
      expect(await (await request(read)).json()).toMatchObject({
        result: {
          data: {
            lesson: { section: 'review', releaseId },
            items: remaining,
            teaching: [],
            review: remaining.map(({ characterId }) => ({
              characterId,
              gloss: expect.any(String),
              audioKey: expect.stringMatching(/^pronunciation\/sha256\//),
            })),
          },
        },
      });
      const completeReview = {
        lessonId,
        operationId: v7(),
        revision: finish.operationId,
        action: 'complete_review',
      };
      expect(
        (await call('lesson.moveCheckpoint', completeReview, '')).status,
      ).toBe(401);
      expect(
        (
          await request('lesson.moveCheckpoint', {
            ...completeReview,
            operationId: v7(),
            revision: last,
          })
        ).status,
      ).toBe(409);
      const [readFirst, readRetry] = await Promise.all([
        request('lesson.moveCheckpoint', completeReview),
        request('lesson.moveCheckpoint', completeReview),
      ]);
      const readCheckpoint = {
        result: {
          data: { section: 'read', revision: completeReview.operationId },
        },
      };
      expect(await readFirst.json()).toEqual(readCheckpoint);
      expect(await readRetry.json()).toEqual(readCheckpoint);
      expect(
        (
          await request('lesson.moveCheckpoint', {
            ...completeReview,
            operationId: v7(),
          })
        ).status,
      ).toBe(409);
      expect(await (await request(read)).json()).toMatchObject({
        result: {
          data: {
            lesson: { section: 'read', completed: false },
            items: remaining,
            review: [],
          },
        },
      });
      const rewindRevision = v7();
      expect(
        (
          await request('lesson.moveCheckpoint', {
            lessonId,
            operationId: rewindRevision,
            revision: completeReview.operationId,
            action: 'back',
            section: 'learn',
            confirmed: true,
          })
        ).status,
      ).toBe(200);
      expect(await (await request(read)).json()).toMatchObject({
        result: { data: { lesson: { section: 'learn' }, teaching: remaining } },
      });
      expect(
        await (await request('lesson.moveCheckpoint', completeReview)).json(),
      ).toEqual(readCheckpoint);
      expect(await (await request(read)).json()).toMatchObject({
        result: {
          data: { lesson: { section: 'learn', revision: rewindRevision } },
        },
      });
      expect(
        (
          await request('lesson.moveCheckpoint', {
            ...completeReview,
            operationId: v7(),
            revision: rewindRevision,
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await db.pool.query(
            'select character_id, replaces_position from unwash.lesson_items where lesson_id = $1 order by position',
            [lessonId],
          )
        ).rows,
      ).toEqual([
        ...original.map((character_id) => ({
          character_id,
          replaces_position: null,
        })),
        {
          character_id: replacementId,
          replaces_position: original.indexOf(skipped) + 1,
        },
        {
          character_id: secondReplacementId,
          replaces_position: original.length + 1,
        },
      ]);
      expect(
        (
          await db.pool.query(
            `select event.character_id, character.state
         from unwash.learning_events event join unwash.user_characters character
           on character.character_id = event.character_id and character.user_id = $2
         where event.lesson_id = $1 and event.kind = 'marked_already_known' order by event.id`,
            [lessonId, learner],
          )
        ).rows,
      ).toEqual(
        [skipped, replacementId, secondReplacementId].map((character_id) => ({
          character_id,
          state: 'learned',
        })),
      );
    } finally {
      await activate(releaseId);
    }
    const next = await getToday(
      database,
      learner,
      { operationId: v7() },
      monday,
    );
    // Queue exhaustion prevents a new lesson until one character is re-queued.
    expect(next).toEqual({ action: 'empty' });
    await db.pool.query(
      "update unwash.user_characters set state = 'queued' where user_id = $1 and character_id = $2",
      [learner, candidates[0]!.id],
    );
    expect(
      await getToday(database, learner, { operationId: v7() }, monday),
    ).toMatchObject({
      action: 'lesson',
      warmup: [skipped!, replacementId, secondReplacementId].map(
        (characterId) => ({ characterId }),
      ),
    });
  });

  it('commits a pinned context reading, lifecycle events and Home completion exactly once', async () => {
    const subject = 'user_context_fixture';
    const learner = await seedCompletedLearner(subject);
    await activate(reviewed.snapshot.release.releaseId);
    const known = reviewed.snapshot.week!.knownCharacterIds;
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
      [learner, fixture.simplified, known],
    );
    const today = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    if (today.action !== 'lesson')
      throw new Error('Expected an assigned lesson.');
    const { id: lessonId } = today.lesson;
    const [train, knownArrival] = today.items;
    expect(train?.characterId).toBe('han-8eca');
    const request = (procedure: string, input?: object) =>
      call(procedure, input, subject);
    const session =
      'lesson.getSession?' +
      new URLSearchParams({ input: JSON.stringify({ lessonId }) });
    const step = (
      action: string,
      revision: string | null,
      operationId = v7(),
    ) =>
      request('lesson.moveCheckpoint', {
        lessonId,
        revision,
        operationId,
        action,
      });
    const warmup = v7();
    expect((await step('complete_warmup', null, warmup)).status).toBe(200);
    const skip = v7();
    expect(
      (
        await request('lesson.markAlreadyKnown', {
          lessonId,
          revision: warmup,
          operationId: skip,
          characterId: knownArrival!.characterId,
        })
      ).status,
    ).toBe(200);
    const review = v7();
    expect((await step('complete_learn', skip, review)).status).toBe(200);
    const finish = {
      lessonId,
      revision: v7(),
      operationId: v7(),
      unknown: ['han-8eca', 'han-4e86'],
    };
    expect(
      (
        await request('lesson.completeContextReading', {
          ...finish,
          revision: review,
        })
      ).status,
    ).toBe(409);
    expect(
      (await step('complete_review', review, finish.revision)).status,
    ).toBe(200);
    const body = (await (await request(session)).json()) as {
      result: { data: Awaited<ReturnType<typeof getLessonSession>> };
    };
    const pinned = body.result.data;
    expect(pinned.reading).toHaveLength(3);
    expect(pinned.reading.map(({ id }) => id)).toEqual(
      pinned.lesson.readingSentenceIds,
    );
    expect(pinned.reading).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'monday-line-2',
          spans: expect.arrayContaining([
            expect.objectContaining({
              start: 0,
              characterId: train!.characterId,
            }),
            expect.objectContaining({
              start: 7,
              characterId: train!.characterId,
            }),
          ]),
        }),
      ]),
    );
    expect(
      (await call('lesson.completeContextReading', finish, '')).status,
    ).toBe(401);
    expect((await call('lesson.completeContextReading', finish)).status).toBe(
      404,
    );
    expect(
      (
        await request('lesson.completeContextReading', {
          ...finish,
          unknown: ['han-884c'],
        })
      ).status,
    ).toBe(400);

    await db.pool.query(`
      create function unwash.fail_context_receipt() returns trigger language plpgsql as $$
      begin raise exception 'test rollback'; end $$;
      create trigger fail_context_receipt before insert on unwash.learning_events
      for each row when (new.kind = 'lesson_completed') execute function unwash.fail_context_receipt()
    `);
    try {
      expect(
        (await request('lesson.completeContextReading', finish)).status,
      ).toBe(500);
      expect(await getDashboard(database, learner, saturday)).toMatchObject({
        action: 'resume',
      });
      expect(
        (
          await db.pool.query(
            "select count(*)::int as count from unwash.learning_events where lesson_id = $1 and (reason = 'context' or kind = 'character_learned')",
            [lessonId],
          )
        ).rows,
      ).toEqual([{ count: 0 }]);
    } finally {
      await db.pool.query(
        'drop trigger fail_context_receipt on unwash.learning_events',
      );
    }

    const [first, retry] = await Promise.all([
      request('lesson.completeContextReading', finish),
      request('lesson.completeContextReading', {
        ...finish,
        unknown: ['han-4e86', 'han-8eca', 'han-8eca'],
      }),
    ]);
    expect(await first.json()).toEqual({ result: { data: { lessonId } } });
    expect(await retry.json()).toEqual({ result: { data: { lessonId } } });
    expect(
      (
        await request('lesson.completeContextReading', {
          ...finish,
          unknown: [],
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await request('lesson.completeContextReading', {
          ...finish,
          operationId: v7(),
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await request('lesson.moveCheckpoint', {
          lessonId,
          operationId: v7(),
          revision: finish.operationId,
          action: 'back',
          section: 'review',
          confirmed: true,
        })
      ).status,
    ).toBe(409);
    expect(await (await request(session)).json()).toMatchObject({
      result: {
        data: {
          lesson: {
            completed: true,
            readingSentenceIds: pinned.lesson.readingSentenceIds,
          },
          reading: [],
          summary: expect.arrayContaining([
            {
              characterId: train!.characterId,
              glyph: '车',
              pinyin: 'chē',
              zhuyin: 'ㄔㄜ',
              outcome: 'character_requeued',
            },
            expect.objectContaining({
              characterId: knownArrival!.characterId,
              outcome: 'marked_already_known',
            }),
            expect.objectContaining({ outcome: 'character_learned' }),
          ]),
        },
      },
    });
    expect(
      (
        await db.pool.query(
          `select character_id, state, queue_priority from unwash.user_characters
       where user_id = $1 and character_id = any($2::text[]) order by character_id`,
          [learner, finish.unknown],
        )
      ).rows,
    ).toEqual(
      [...finish.unknown].sort().map((character_id) => ({
        character_id,
        state: 'queued',
        queue_priority: 1,
      })),
    );
    expect(
      (
        await db.pool.query(
          `select kind, count(*)::int as count from unwash.learning_events where lesson_id = $1
       and kind in ('lesson_completed', 'character_learned', 'character_requeued') group by kind order by kind`,
          [lessonId],
        )
      ).rows,
    ).toEqual([
      { kind: 'character_learned', count: 4 },
      { kind: 'character_requeued', count: 2 },
      { kind: 'lesson_completed', count: 1 },
    ]);
    expect(await getDashboard(database, learner, saturday)).toMatchObject({
      action: 'completed',
      completedLessonId: lessonId,
      nextUnlock: expect.any(String),
      week: expect.arrayContaining([
        expect.objectContaining({ current: true, state: 'completed' }),
      ]),
    });
    const following = await getToday(
      database,
      learner,
      { operationId: v7() },
      monday,
    );
    if (following.action !== 'lesson')
      throw new Error('Expected the next lesson.');
    expect(
      following.items
        .slice(0, 2)
        .map(({ characterId }) => characterId)
        .sort(),
    ).toEqual([...finish.unknown].sort());
    expect(following.warmup.map(({ characterId }) => characterId)).toContain(
      knownArrival!.characterId,
    );
    expect(
      following.warmup.some(({ characterId }) =>
        finish.unknown.includes(characterId),
      ),
    ).toBe(false);
  });

  it('runs the reviewed Monday–Saturday loop and grants the transit achievement only at the final boundary', async () => {
    const subject = 'user_transit_week';
    const learner = await seedCompletedLearner(subject);
    const releaseId = reviewed.snapshot.release.releaseId;
    await activate(releaseId);
    const milestone = reviewed.snapshot.milestones[0]!;
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
      [learner, fixture.simplified, reviewed.snapshot.week!.knownCharacterIds],
    );
    await db.pool.query(
      'insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved) values ($1, $2, $3, $4, true)',
      [learner, fixture.simplified, releaseId, v7()],
    );
    await db.pool.query(
      'insert into unwash.user_milestone_priorities values ($1, $2, 1)',
      [learner, milestone.id],
    );

    const request = (procedure: string, input?: object) =>
      call(procedure, input, subject);
    const move = async (
      lessonId: string,
      revision: string | null,
      action: string,
      extra = {},
    ) => {
      const operationId = v7();
      expect(
        (
          await request('lesson.moveCheckpoint', {
            lessonId,
            revision,
            operationId,
            action,
            ...extra,
          })
        ).status,
      ).toBe(200);
      return operationId;
    };
    const countAwards = async () =>
      (
        await db.pool.query(
          'select count(*)::int as count from unwash.user_milestone_completions where user_id = $1',
          [learner],
        )
      ).rows[0].count;
    let milestoneLessonId = '';
    const requeued = milestone.characterIds[0]!;
    const alreadyKnown = milestone.characterIds[1]!;
    for (let day = 0; day < 6; day += 1) {
      const clock = at(new Date(Date.UTC(2026, 2, 9 + day, 18)).toISOString());
      const assignment = await getToday(
        database,
        learner,
        { operationId: v7() },
        clock,
      );
      if (assignment.action !== 'lesson')
        throw new Error('Expected an assigned weekday lesson.');
      const lessonId = assignment.lesson.id;
      const session =
        'lesson.getSession?' +
        new URLSearchParams({ input: JSON.stringify({ lessonId }) });
      expect(assignment.items).toHaveLength(5);
      if (day === 1) {
        expect(assignment.items[0]?.characterId).toBe(requeued);
        expect(
          assignment.warmup.map(({ characterId }) => characterId),
        ).toContain(alreadyKnown);
      }
      let revision = await move(
        lessonId,
        assignment.lesson.revision,
        'complete_warmup',
      );
      if (day === 0) {
        const operationId = v7();
        expect(
          (
            await request('lesson.markAlreadyKnown', {
              lessonId,
              revision,
              operationId,
              characterId: alreadyKnown,
            })
          ).status,
        ).toBe(200);
        revision = operationId;
      }
      revision = await move(lessonId, revision, 'complete_learn');
      revision = await move(lessonId, revision, 'complete_review');
      const finish = {
        lessonId,
        revision,
        operationId: v7(),
        unknown: day === 0 ? [requeued] : [],
      };
      if (day === 0) {
        const resumed = await getToday(
          database,
          learner,
          { operationId: v7() },
          clock,
        );
        expect(resumed).toMatchObject({
          lesson: { id: lessonId, section: 'read', revision },
          reading: expect.arrayContaining([
            expect.objectContaining({ id: 'monday-line-2' }),
          ]),
        });
        const rewound = await move(lessonId, revision, 'back', {
          section: 'review',
          confirmed: true,
        });
        expect(
          (await request('lesson.completeContextReading', finish)).status,
        ).toBe(409);
        finish.revision = await move(lessonId, rewound, 'complete_review');
      }
      if (day === 5) {
        milestoneLessonId = lessonId;
        await db.pool.query(`
          create function unwash.fail_transit_award() returns trigger language plpgsql as $$
          begin raise exception 'test rollback'; end $$;
          create trigger fail_transit_award before insert on unwash.user_milestone_completions
          for each row execute function unwash.fail_transit_award()
        `);
        try {
          expect(
            (await request('lesson.completeContextReading', finish)).status,
          ).toBe(500);
          expect(await countAwards()).toBe(0);
          expect(await getDashboard(database, learner, clock)).toMatchObject({
            action: 'resume',
          });
          expect(await (await request(session)).json()).toMatchObject({
            result: {
              data: {
                lesson: { section: 'read', completed: false },
                achievementPending: false,
              },
            },
          });
        } finally {
          await db.pool.query(
            'drop trigger fail_transit_award on unwash.user_milestone_completions',
          );
        }
        const earlier = await getDashboard(database, learner, clock);
        expect(earlier).toMatchObject({
          progress: {
            milestones: [{ id: milestone.id, remaining: expect.any(Number) }],
          },
        });
      }
      expect(
        (await request('lesson.completeContextReading', finish)).status,
      ).toBe(200);
      expect(
        (await request('lesson.completeContextReading', finish)).status,
      ).toBe(200);
      expect(await countAwards()).toBe(day === 5 ? 1 : 0);
      expect(await (await request(session)).json()).toMatchObject({
        result: {
          data: { lesson: { completed: true }, achievementPending: day === 5 },
        },
      });
    }

    const sundayDashboard = await getDashboard(
      database,
      learner,
      at('2026-03-15T18:00Z'),
    );
    expect(sundayDashboard).toMatchObject({
      pendingAchievementLessonId: milestoneLessonId,
      progress: { milestones: [{ id: milestone.id, remaining: 0 }] },
    });
    expect(
      'week' in sundayDashboard &&
        sundayDashboard.week.filter(({ state }) => state === 'completed'),
    ).toHaveLength(6);

    await db.pool.query(
      'update unwash.user_milestone_priorities set rank = 2 where user_id = $1 and milestone_id = $2',
      [learner, milestone.id],
    );
    expect(
      (
        await db.pool.query(
          'select lesson_id, rank, presented_at from unwash.user_milestone_completions where user_id = $1',
          [learner],
        )
      ).rows,
    ).toEqual([{ lesson_id: milestoneLessonId, rank: 1, presented_at: null }]);

    const claim = { lessonId: milestoneLessonId, operationId: v7() };
    expect((await call('lesson.claimAchievement', claim, '')).status).toBe(401);
    expect((await call('lesson.claimAchievement', claim)).status).toBe(404);
    const [first, retry] = await Promise.all([
      request('lesson.claimAchievement', claim),
      request('lesson.claimAchievement', claim),
    ]);
    const award = {
      id: milestone.id,
      goal: milestone.goal,
      action: milestone.action,
    };
    expect(await first.json()).toEqual({
      result: { data: { achievements: [award] } },
    });
    expect(await retry.json()).toEqual({
      result: { data: { achievements: [award] } },
    });
    expect(
      await (
        await request('lesson.claimAchievement', {
          ...claim,
          operationId: v7(),
        })
      ).json(),
    ).toEqual({ result: { data: { achievements: [] } } });
    const refreshed = await getDashboard(
      database,
      learner,
      at('2026-03-15T18:00Z'),
    );
    expect(refreshed).toMatchObject({ pendingAchievementLessonId: undefined });
    expect(await countAwards()).toBe(1);
  });

  it('reads sentences with characters below the starting level and teaches the ones marked unknown', async () => {
    const subject = 'user_hsk_two_start';
    const learner = await seedCompletedLearner(subject, 2);
    await activate(reviewed.snapshot.release.releaseId);
    const levelOf = new Map(
      reviewed.snapshot.characters.map(({ id, level }) => [id, level]),
    );
    const assignment = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    if (assignment.action !== 'lesson') throw new Error('Expected a lesson.');
    const lessonId = assignment.lesson.id;
    const request = (procedure: string, input: object) =>
      call(procedure, { lessonId, ...input }, subject);
    let revision = assignment.lesson.revision;
    for (const action of [
      'complete_warmup',
      'complete_learn',
      'complete_review',
    ]) {
      const operationId = v7();
      expect(
        (
          await request('lesson.moveCheckpoint', {
            revision,
            operationId,
            action,
          })
        ).status,
      ).toBe(200);
      revision = operationId;
    }

    const session = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    if (session.action !== 'lesson') throw new Error('Expected a lesson.');
    const spans = session.reading.flatMap((sentence) => sentence.spans);
    const assumed = spans.filter(
      ({ characterId }) => levelOf.get(characterId) === 'hsk-1',
    );
    expect(session.reading.length).toBeGreaterThan(0);
    expect(assumed.length).toBeGreaterThan(0);
    const unknown = assumed[0]!.characterId;
    const before = await getDashboard(database, learner, saturday);

    expect(
      (
        await request('lesson.completeContextReading', {
          revision,
          operationId: v7(),
          unknown: [unknown],
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await db.pool.query(
          `select state, queue_priority from unwash.user_characters
           where user_id = $1 and character_id = $2`,
          [learner, unknown],
        )
      ).rows,
    ).toEqual([{ state: 'queued', queue_priority: 1 }]);
    const after = await getDashboard(database, learner, saturday);
    expect(after.progress!.target).toBe(before.progress!.target + 1);

    const next = await getToday(
      database,
      learner,
      { operationId: v7() },
      at('2026-03-16T18:00Z'),
    );
    if (next.action !== 'lesson') throw new Error('Expected a lesson.');
    expect(next.items[0]!.characterId).toBe(unknown);
  });

  it('sends back a character marked Already Know when reading shows it is unknown', async () => {
    const subject = 'user_known_then_unknown';
    const learner = await seedCompletedLearner(subject);
    await activate(reviewed.snapshot.release.releaseId);
    const read = () =>
      getToday(database, learner, { operationId: v7() }, saturday);
    const request = async (procedure: string, input: object) => {
      const session = await read();
      if (session.action !== 'lesson') throw new Error('Expected a lesson.');
      const response = await call(
        procedure,
        {
          lessonId: session.lesson.id,
          revision: session.lesson.revision,
          operationId: v7(),
          ...input,
        },
        subject,
      );
      expect(response.status).toBe(200);
    };
    const opened = await read();
    if (opened.action !== 'lesson') throw new Error('Expected a lesson.');
    // Knowing the other characters makes the reviewed sentences readable.
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id
       on conflict do nothing`,
      [
        learner,
        fixture.simplified,
        reviewed.snapshot.characters.map(({ id }) => id),
      ],
    );
    await request('lesson.moveCheckpoint', { action: 'complete_warmup' });
    const marked = opened.items[0]!.characterId;
    await request('lesson.markAlreadyKnown', { characterId: marked });
    await request('lesson.moveCheckpoint', { action: 'complete_learn' });
    await request('lesson.moveCheckpoint', { action: 'complete_review' });
    const reading = await read();
    if (reading.action !== 'lesson') throw new Error('Expected a lesson.');
    expect(
      reading.reading.flatMap(({ spans }) =>
        spans.map(({ characterId }) => characterId),
      ),
    ).toContain(marked);
    await request('lesson.completeContextReading', { unknown: [marked] });
    const done = await read();
    if (done.action !== 'lesson') throw new Error('Expected a lesson.');
    expect(done.summary).toContainEqual(
      expect.objectContaining({
        characterId: marked,
        outcome: 'character_requeued',
      }),
    );
  });

  it('waits for Finish when the last required character was marked Already Know', async () => {
    const subject = 'user_already_known_milestone';
    const learner = await seedCompletedLearner(subject);
    const releaseId = reviewed.snapshot.release.releaseId;
    await activate(releaseId);
    const milestone = reviewed.snapshot.milestones[0]!;
    const [last, ...prior] = milestone.characterIds;
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
      [
        learner,
        fixture.simplified,
        [...new Set([...prior, ...reviewed.snapshot.week!.knownCharacterIds])],
      ],
    );
    await db.pool.query(
      'insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved) values ($1, $2, $3, $4, true)',
      [learner, fixture.simplified, releaseId, v7()],
    );
    await db.pool.query(
      'insert into unwash.user_milestone_priorities values ($1, $2, 1)',
      [learner, milestone.id],
    );
    const assignment = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    if (assignment.action !== 'lesson')
      throw new Error('Expected last required character.');
    const lessonId = assignment.lesson.id;
    const request = (procedure: string, input: object) =>
      call(procedure, { lessonId, ...input }, subject);
    let revision = assignment.lesson.revision;
    for (const action of [
      'complete_warmup',
      'mark',
      'complete_learn',
      'complete_review',
    ]) {
      const operationId = v7();
      const response =
        action === 'mark'
          ? await request('lesson.markAlreadyKnown', {
              revision,
              operationId,
              characterId: last,
            })
          : await request('lesson.moveCheckpoint', {
              revision,
              operationId,
              action,
            });
      expect(response.status).toBe(200);
      revision = operationId;
    }
    expect(await getDashboard(database, learner, saturday)).toMatchObject({
      pendingAchievementLessonId: undefined,
    });
    expect(
      (await request('lesson.claimAchievement', { operationId: v7() })).status,
    ).toBe(409);
    expect(
      (
        await request('lesson.completeContextReading', {
          revision,
          operationId: v7(),
          unknown: [],
        })
      ).status,
    ).toBe(200);
    expect(await getDashboard(database, learner, saturday)).toMatchObject({
      pendingAchievementLessonId: lessonId,
    });
  });

  it('opens the week’s deck after its first lesson and records passes without changing learned state', async () => {
    const subject = 'user_practice_fixture';
    const learner = await seedCompletedLearner(subject);
    await activate(reviewed.snapshot.release.releaseId);
    const request = (procedure: string, input?: object) =>
      call(procedure, input, subject);
    const deckAt = (clock: () => Date) => getWeekDeck(database, learner, clock);
    const attempts = async () =>
      (
        await db.pool.query(
          'select pass_id, position, character_id, mode, result from unwash.practice_attempts where user_id = $1 order by occurred_at, position',
          [learner],
        )
      ).rows;
    const learning = async () =>
      (
        await db.pool.query(
          `select (select jsonb_agg(c order by character_id) from unwash.user_characters c where user_id = $1) as characters,
            (select count(*)::int from unwash.learning_events e join unwash.lesson_instances l on l.id = e.lesson_id where l.user_id = $1) as events`,
          [learner],
        )
      ).rows[0];

    expect(await deckAt(saturday)).toEqual({ action: 'lesson_first' });
    expect(await deckAt(sunday)).toEqual({ action: 'lesson_first' });
    const today = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    if (today.action !== 'lesson')
      throw new Error('Expected an assigned lesson.');
    const { id: lessonId } = today.lesson;
    expect(await deckAt(saturday)).toEqual({ action: 'lesson_first' });

    const warmup = v7();
    await request('lesson.moveCheckpoint', {
      lessonId,
      revision: null,
      operationId: warmup,
      action: 'complete_warmup',
    });
    const known = today.items[1]!.characterId;
    expect(
      (
        await request('lesson.markAlreadyKnown', {
          lessonId,
          revision: warmup,
          operationId: v7(),
          characterId: known,
        })
      ).status,
    ).toBe(200);
    const pass = {
      operationId: v7(),
      week: '2026-03-02',
      attempts: [{ characterId: known, result: 'missed' }],
    };
    expect((await request('practice.recordPass', pass)).status).toBe(400);
    await finish(learner, lessonId, '2026-03-08T07:59:59Z');

    const { rows: assigned } = await db.pool.query<{ character_id: string }>(
      'select character_id from unwash.lesson_items where lesson_id = $1 order by position',
      [lessonId],
    );
    const ids = assigned.map(({ character_id }) => character_id);
    const deck = await deckAt(saturday);
    if (deck.action !== 'deck') throw new Error('Expected a practice deck.');
    expect(deck.week).toBe('2026-03-02');
    expect(deck.cards.map(({ characterId }) => characterId)).toEqual(ids);
    expect(ids).toHaveLength(6);
    expect(ids).toContain(known);
    expect(await deckAt(sunday)).toEqual(deck);
    expect(await deckAt(monday)).toEqual({ action: 'lesson_first' });

    const before = await learning();
    const full = {
      operationId: v7(),
      week: deck.week,
      attempts: ids.map((characterId, index) => ({
        characterId,
        result: index % 2 ? 'missed' : 'got_it',
      })),
    };
    expect((await call('practice.getWeekDeck', undefined, '')).status).toBe(
      401,
    );
    expect((await call('practice.recordPass', full, '')).status).toBe(401);
    // Another learner has no such lesson this week.
    expect((await call('practice.recordPass', full)).status).toBe(400);
    for (const week of ['2026-03-03', '2026-02-23', '2026-03-09', 'soon'])
      expect(
        (await request('practice.recordPass', { ...full, week })).status,
      ).toBe(400);
    for (const invalid of [
      [],
      [full.attempts[0], full.attempts[0]],
      [{ characterId: 'han-ffff', result: 'missed' }],
      [{ characterId: known, result: 'skipped' }],
    ])
      expect(
        (
          await request('practice.recordPass', {
            ...full,
            operationId: v7(),
            attempts: invalid,
          })
        ).status,
      ).toBe(400);
    expect(await attempts()).toEqual([]);

    const replies = await Promise.all([
      request('practice.recordPass', full),
      request('practice.recordPass', full),
    ]);
    for (const reply of replies)
      expect(await reply.json()).toEqual({ result: { data: { recorded: 6 } } });
    expect(
      (
        await request('practice.recordPass', {
          ...full,
          attempts: full.attempts.slice(1),
        })
      ).status,
    ).toBe(409);
    expect((await request('practice.recordPass', pass)).status).toBe(200);
    expect(await attempts()).toEqual([
      ...full.attempts.map(({ characterId, result }, index) => ({
        pass_id: full.operationId,
        position: index + 1,
        character_id: characterId,
        mode: 'today',
        result,
      })),
      {
        pass_id: pass.operationId,
        position: 1,
        character_id: known,
        mode: 'today',
        result: 'missed',
      },
    ]);
    expect(await learning()).toEqual(before);
    await expect(
      runtime.query("update unwash.practice_attempts set result = 'got_it'"),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('confirms difficulty decisions once, resets the count, and expires old practice', async () => {
    const subject = 'user_difficulty_fixture';
    const learner = await seedCompletedLearner(subject);
    await activate(reviewed.snapshot.release.releaseId);
    const today = await getToday(
      database,
      learner,
      { operationId: v7() },
      saturday,
    );
    if (today.action !== 'lesson')
      throw new Error('Expected an assigned lesson.');
    const { id: lessonId } = today.lesson;
    await finish(learner, lessonId, '2026-03-08T07:59:59Z');
    const [first, second] = today.items.map(({ characterId }) => characterId);
    const save = (
      characterId: string,
      result: string,
      decision?: string,
      operationId = v7(),
    ) =>
      call(
        'practice.recordPass',
        {
          operationId,
          week: '2026-03-02',
          attempts: [{ characterId, result, ...(decision && { decision }) }],
        },
        subject,
      );
    const card = async (characterId: string) => {
      const deck = await getWeekDeck(database, learner, saturday);
      if (deck.action !== 'deck') throw new Error('Expected a practice deck.');
      return deck.cards.find((entry) => entry.characterId === characterId)!;
    };
    const count = async (table: string) =>
      (
        await db.pool.query(
          `select count(*)::int as count from unwash.${table} where user_id = $1`,
          [learner],
        )
      ).rows[0].count;

    expect((await save(first!, 'got_it', 'send_back')).status).toBe(400);
    expect(
      (
        await call(
          'practice.recordPass',
          {
            operationId: v7(),
            week: '2026-03-02',
            attempts: [first, second].map((characterId) => ({
              characterId,
              result: 'missed',
              decision: 'send_back',
            })),
          },
          subject,
        )
      ).status,
    ).toBe(400);

    // A decision without three misses in the window is not recorded.
    expect((await save(first!, 'missed', 'keep_practicing')).status).toBe(200);
    expect(await count('practice_decisions')).toBe(0);
    await save(first!, 'missed');
    expect(await card(first!)).toMatchObject({
      learned: true,
      recent: ['missed', 'missed'],
    });
    await save(first!, 'missed', 'keep_practicing');
    expect(await count('practice_decisions')).toBe(1);
    expect(await card(first!)).toMatchObject({ learned: true, recent: [] });

    for (const result of ['missed', 'got_it', 'missed', 'got_it'])
      await save(first!, result);
    expect((await card(first!)).recent).toHaveLength(4);
    const operationId = v7();
    const replies = await Promise.all([
      save(first!, 'missed', 'send_back', operationId),
      save(first!, 'missed', 'send_back', operationId),
      save(first!, 'missed', 'send_back'),
    ]);
    expect(replies.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(await count('practice_decisions')).toBe(2);
    expect(
      (
        await db.pool.query(
          'select character_id, source from unwash.character_requeues where user_id = $1',
          [learner],
        )
      ).rows,
    ).toEqual([{ character_id: first, source: 'practice' }]);
    expect((await card(first!)).learned).toBe(false);
    expect(await card(second!)).toMatchObject({ learned: true, recent: [] });

    // The week began at midnight on Monday, March 2 in Los Angeles. Only this
    // learner's rows from before then go.
    await db.pool.query(
      `insert into unwash.practice_attempts (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
       select owner, gen_random_uuid(), 1, $3, $4, 'today', 'missed', at
       from unnest($1::uuid[]) as owner, unnest($2::timestamptz[]) as at`,
      [
        [learner, userId],
        ['2026-03-02T07:59:59Z', '2026-03-02T08:00:00Z'],
        fixture.simplified,
        second,
      ],
    );
    await save(second!, 'got_it');
    expect(
      (
        await db.pool.query(
          "select user_id = $1 as mine, count(*)::int as count from unwash.practice_attempts where user_id = any($2) and occurred_at <= '2026-03-02T08:00:00Z' group by 1 order by 1",
          [learner, [learner, userId]],
        )
      ).rows,
    ).toEqual([
      { mine: false, count: 2 },
      { mine: true, count: 1 },
    ]);
    expect((await card(second!)).recent).toEqual(['got_it']);

    // The runtime role cannot delete anything from the current week, even
    // without the app's own cutoff.
    await db.pool.query(
      `insert into unwash.practice_attempts (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
       values ($1, gen_random_uuid(), 1, $2, $3, 'today', 'missed', now())`,
      [learner, fixture.simplified, second],
    );
    const current = async () =>
      (
        await db.pool.query(
          "select count(*)::int as count from unwash.practice_attempts where user_id = $1 and occurred_at > now() - interval '1 hour'",
          [learner],
        )
      ).rows[0].count;
    const kept = await current();
    expect(kept).toBeGreaterThan(0);
    await runtime.query(
      'delete from unwash.practice_attempts where user_id = $1',
      [learner],
    );
    expect(await current()).toBe(kept);
    expect(await count('practice_attempts')).toBe(kept);
  });

  it.each([
    ['America/Los_Angeles', '2026-03-02T08:00:00Z', '2026-03-09T07:00:00Z'],
    ['America/Los_Angeles', '2026-10-26T07:00:00Z', '2026-11-02T08:00:00Z'],
    ['Asia/Kathmandu', '2026-03-01T18:15:00Z', '2026-03-08T18:15:00Z'],
    ['Pacific/Kiritimati', '2026-03-01T10:00:00Z', '2026-03-08T10:00:00Z'],
  ])('starts and ends the week at local midnight in %s', async (...row) => {
    const [timezone, start, end] = row;
    const subject = 'user_week_' + timezone + start;
    const learner = await seedCompletedLearner(subject);
    await activate(reviewed.snapshot.release.releaseId);
    await db.pool.query('update unwash.users set timezone = $2 where id = $1', [
      learner,
      timezone,
    ]);
    const before = (instant: string) =>
      new Date(Date.parse(instant) - 1).toISOString();
    const [previous, first, last] = reviewed.snapshot.characters.map(
      ({ id }) => id,
    ) as [string, string, string];
    await seedLesson(learner, '2026-01-01', before(start), [previous]);
    await seedLesson(learner, '2026-01-02', start, [first]);
    const ids = async (instant: string) => {
      const deck = await getWeekDeck(database, learner, at(instant));
      return deck.action === 'deck'
        ? deck.cards.map(({ characterId }) => characterId)
        : deck.action;
    };
    expect(await ids(start)).toEqual([first]);
    await seedLesson(learner, '2026-01-03', before(end), [last]);
    expect(await ids(before(end))).toEqual([first, last]);
    expect(await ids(end)).toBe('lesson_first');

    // A pass from the old week is still accepted once the next has begun, but
    // it covers only that week's characters.
    const deck = await getWeekDeck(database, learner, at(before(end)));
    if (deck.action !== 'deck') throw new Error('Expected a practice deck.');
    const save = (characterId: string) =>
      call(
        'practice.recordPass',
        {
          operationId: v7(),
          week: deck.week,
          attempts: [{ characterId, result: 'missed' }],
        },
        subject,
      );
    expect((await save(last)).status).toBe(200);
    expect((await save(previous)).status).toBe(400);
    const [next] = reviewed.snapshot.characters.slice(3);
    await seedLesson(learner, '2026-01-04', end, [next!.id]);
    expect((await save(next!.id)).status).toBe(400);
  });

  it('replaces known characters repeatedly without affecting another learner', async () => {
    await activate(reviewed.snapshot.release.releaseId);
    async function start(subject: string) {
      const learner = await seedCompletedLearner(subject);
      const today = await getToday(
        database,
        learner,
        { operationId: v7() },
        saturday,
      );
      if (today.action !== 'lesson')
        throw new Error('Expected an assigned lesson.');
      const lessonId = today.lesson.id;
      let revision = v7();
      const warmup = {
        lessonId,
        operationId: revision,
        revision: null,
        action: 'complete_warmup',
      };
      expect(
        (await call('lesson.moveCheckpoint', warmup, subject)).status,
      ).toBe(200);
      const characters = today.items.map(({ characterId }) => characterId);
      async function press(characterId: string) {
        const operationId = v7();
        const response = await call(
          'lesson.markAlreadyKnown',
          { lessonId, revision, operationId, characterId },
          subject,
        );
        expect(response.status).toBe(200);
        revision = operationId;
        const { result } = (await response.json()) as {
          result: { data: { replacementId: string } };
        };
        return result.data.replacementId;
      }
      return { characters, press };
    }
    const first = await start('user_known_first');
    const second = await start('user_known_second');
    expect(second.characters).toEqual(first.characters);

    // Each replacement is marked as known in turn.
    const shown = [...first.characters];
    let next = shown[0]!;
    const replacements = [];
    for (let press = 0; press < 5; press++) {
      next = await first.press(next);
      expect(shown).not.toContain(next);
      shown.push(next);
      replacements.push(next);
    }
    // The other learner knows none of those, so the same choices come up.
    expect(await second.press(second.characters[0]!)).toBe(replacements[0]);
  });

  it('builds one deck from the week’s lessons, releases, and relearned characters', async () => {
    const subject = 'user_week_deck';
    const learner = await seedCompletedLearner(subject);
    const other = await seedCompletedLearner('user_week_other');
    const old = reviewed.snapshot;
    const newer = structuredClone(old);
    newer.release.releaseId = v7();
    newer.release.version = 'week-deck.2';
    for (const character of newer.characters) character.gloss += ' (newer)';
    await insertRelease(newer, 'c'.repeat(64));
    await activate(newer.release.releaseId);
    const [a, b, c, d, e] = old.characters.map(({ id }) => id) as [
      string,
      string,
      string,
      string,
      string,
    ];
    const gloss = (id: string) =>
      old.characters.find((character) => character.id === id)!.gloss;
    const wednesday = at('2026-03-04T18:00Z');
    const friday = at('2026-03-06T18:00Z');
    const deckAt = async (clock: () => Date) => {
      const deck = await getWeekDeck(database, learner, clock);
      if (deck.action !== 'deck') throw new Error('Expected a practice deck.');
      return deck.cards.map(({ characterId, gloss, learned, recent }) => ({
        characterId,
        gloss,
        learned,
        recent,
      }));
    };
    const miss = (owner: string, characterId: string, instant: string) =>
      db.pool.query(
        `insert into unwash.practice_attempts (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
         values ($1, gen_random_uuid(), 1, $2, $3, 'today', 'missed', $4)`,
        [owner, fixture.simplified, characterId, instant],
      );

    await seedLesson(learner, '2026-03-02', '2026-03-02T18:00Z', [a, b, c]);
    await seedLesson(other, '2026-03-02', '2026-03-02T18:00Z', [a, e]);
    await miss(learner, a, '2026-03-02T19:00Z');
    await miss(learner, b, '2026-03-02T19:00Z');
    await miss(learner, b, '2026-03-03T19:00Z');
    await miss(other, a, '2026-03-02T19:00Z');
    const card = (characterId: string, recent: string[], learned = true) => ({
      characterId,
      gloss: gloss(characterId),
      learned,
      recent,
    });
    // Earlier characters are open before Wednesday's lesson has started.
    expect(await deckAt(wednesday)).toEqual([
      card(a, ['missed']),
      card(b, ['missed', 'missed']),
      card(c, []),
    ]);

    // Sent back and assigned again: hidden until that lesson is complete.
    const relearned = await seedLesson(
      learner,
      '2026-03-04',
      null,
      [b, d],
      newer.release.releaseId,
    );
    expect(await deckAt(wednesday)).toEqual([card(a, ['missed']), card(c, [])]);
    await finish(learner, relearned, '2026-03-04T19:00Z');
    await db.pool.query(
      "update unwash.user_characters set state = 'queued' where user_id = $1 and character_id = $2",
      [learner, c],
    );
    const complete = [
      card(a, ['missed']),
      card(c, [], false),
      { ...card(b, []), gloss: gloss(b) + ' (newer)' },
      { ...card(d, []), gloss: gloss(d) + ' (newer)' },
    ];
    expect(await deckAt(friday)).toEqual(complete);
    expect(await deckAt(at('2026-03-08T18:00Z'))).toEqual(complete);
    await miss(learner, b, '2026-03-05T19:00Z');
    expect((await deckAt(friday))[2]!.recent).toEqual(['missed']);

    const decide = (characterId: string) =>
      call(
        'practice.recordPass',
        {
          operationId: v7(),
          week: '2026-03-02',
          attempts: [
            { characterId, result: 'missed', decision: 'keep_practicing' },
          ],
        },
        subject,
      );
    // Four misses in all, but only two since it was learned again.
    expect((await decide(b)).status).toBe(200);
    // Two saved misses from different days and this one reach the prompt.
    await miss(learner, a, '2026-03-05T19:00Z');
    expect((await decide(a)).status).toBe(200);
    expect(
      (
        await db.pool.query(
          'select character_id from unwash.practice_decisions where user_id = $1',
          [learner],
        )
      ).rows,
    ).toEqual([{ character_id: a }]);
    const after = await deckAt(friday);
    expect(after[0]!.recent).toEqual([]);
    expect(after[2]!.recent).toEqual(['missed', 'missed']);
  });

  it('explains an empty week', async () => {
    const learner = await seedCompletedLearner('user_week_empty');
    await activate(reviewed.snapshot.release.releaseId);
    const deckAt = (clock: () => Date) => getWeekDeck(database, learner, clock);
    expect(await deckAt(saturday)).toEqual({ action: 'lesson_first' });
    expect(await deckAt(sunday)).toEqual({ action: 'lesson_first' });
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
      [
        learner,
        fixture.simplified,
        reviewed.snapshot.characters.map(({ id }) => id),
      ],
    );
    expect(await deckAt(saturday)).toEqual({ action: 'empty' });
    await db.pool.query(
      'update unwash.users set timezone = null where id = $1',
      [learner],
    );
    expect(await deckAt(saturday)).toEqual({ action: 'timezone_required' });
  });

  it('adds an eligible goal without changing assigned lessons or prior learning', async () => {
    const trackReleases = join(root, 'releases', 'mandarin-simplified');
    const [parent, preview] = await Promise.all(
      ['transit-v2', 'reading-goals-preview-v1'].map((version) =>
        compileRelease(root, join(trackReleases, version)),
      ),
    );
    const releaseId = await insertRelease(parent!.snapshot, parent!.hash);
    const nextReleaseId = await insertRelease(preview!.snapshot, preview!.hash);
    await activate(releaseId);
    const learner = await seedCompletedLearner('user_preview_upgrade');
    const transit = 'read-transit-signs';
    const family = 'read-family-messages';
    await db.pool.query(
      'insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved) values ($1, $2, $3, $4, true)',
      [learner, fixture.simplified, releaseId, v7()],
    );
    await db.pool.query(
      'insert into unwash.user_milestone_priorities (user_id, milestone_id, rank) values ($1, $2, 1)',
      [learner, transit],
    );
    const due = () =>
      getToday(database, learner, { operationId: v7() }, monday);
    const assigned = await due();
    if (assigned.action !== 'lesson')
      throw new Error('Expected an assigned lesson.');

    await activate(nextReleaseId);
    const settings = await getSettings(database, learner, monday);
    expect(settings.ranking).toMatchObject({
      releaseId: nextReleaseId,
      hasNewMilestones: true,
      milestones: [{ id: transit }, { id: family }],
    });
    const save = (ranking: string[]) =>
      reorderMilestones(database, learner, {
        operationId: v7(),
        releaseId: nextReleaseId,
        ranking,
      });
    await save([transit, family]);
    expect(
      (await getSettings(database, learner, monday)).ranking?.hasNewMilestones,
    ).toBe(false);
    await save([family, transit]);
    expect(await due()).toEqual(assigned);
    await finish(learner, assigned.lesson.id, monday().toISOString());
    const next = await getToday(
      database,
      learner,
      { operationId: v7() },
      at('2026-03-10T07:00:00Z'),
    );
    expect(next).toMatchObject({
      action: 'lesson',
      lesson: { releaseId: nextReleaseId },
    });
    if (next.action !== 'lesson') throw new Error('Expected a new lesson.');
    const glyphs = new Map(
      preview!.snapshot.characters.map(({ id, glyph }) => [id, glyph]),
    );
    expect(
      next.items.map(({ characterId }) => glyphs.get(characterId)).join(''),
    ).toBe('到我儿从前');
  });
});
