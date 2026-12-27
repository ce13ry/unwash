import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compileRelease } from '../scripts/curriculum/compile';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import { getActivityMonth } from '../src/activity-history';
import { getDashboard, getToday } from '../src/daily-assignment';
import { selectQueue } from '../src/learning-queue';
import { findLesson } from '../src/lesson-session';
import { loadLearningAccount } from '../src/onboarding-completion';
import type { getDatabase } from '../src/database/client';
import { sendBackToLearn } from '../src/library';
import { getWeekDeck, recordPass } from '../src/practice';
import {
  getSettings,
  reorderMilestones,
  updateBundleSize,
  updateTimezone,
} from '../src/settings';
import { completeReview, getReport, openReview } from '../src/weekly';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const at = (instant: string) => () => new Date(instant);
const zone = 'America/Los_Angeles';
const week = '2026-03-02';
const sunday = at('2026-03-08T18:00Z');

describe.runIf(Boolean(testDatabaseUrl))('P4-D Sunday review', () => {
  let db: Awaited<ReturnType<typeof disposableDatabase>>;
  let runtime: Pool;
  let database: ReturnType<typeof getDatabase>;
  let app: ReturnType<typeof createApp>;
  let reviewed: Awaited<ReturnType<typeof compileRelease>>;
  let ids: string[];

  async function seedLearner(clerkId: string, timezone: string | null = zone) {
    const learner = v7();
    await db.pool.query(
      "insert into unwash.users (id, clerk_user_id, timezone, onboarding_status) values ($1, $2, $3, 'completed')",
      [learner, clerkId, timezone],
    );
    await db.pool.query(
      `insert into unwash.learning_profiles (user_id, track_id, pronunciation_system, start_level_ordinal, target_level_ordinal,
         daily_bundle_size, placement_algorithm_version, placement_locked_at, learning_started_at)
       values ($1, $2, 'pinyin', 1, 2, 5, 'test', '2026-01-01', '2026-01-01')`,
      [learner, fixture.simplified],
    );
    return learner;
  }

  async function setState(learner: string, state: string, chosen: string[]) {
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, $3, 0 from unnest($4::text[]) as id
       on conflict (user_id, track_id, character_id) do update set state = excluded.state`,
      [learner, fixture.simplified, state, chosen],
    );
  }

  /** Adds one lesson with its events at the given instant. */
  async function seedLesson(
    learner: string,
    localDate: string,
    instant: string,
    {
      learned = [],
      known = [],
      unknown = [],
      unknownEarlier = [],
      warmup = [],
      warmupSentBack = [],
      completed = true,
      section = 'read',
      releaseId = reviewed.snapshot.release.releaseId,
    }: {
      learned?: string[];
      known?: string[];
      /** New characters marked unknown in reading. */
      unknown?: string[];
      /** Characters learned before this lesson and marked unknown in reading. */
      unknownEarlier?: string[];
      warmup?: string[];
      warmupSentBack?: string[];
      completed?: boolean;
      section?: string | null;
      releaseId?: string;
    },
  ) {
    const lessonId = v7();
    await db.pool.query(
      `insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at,
         completed_at, current_section, checkpoint_revision)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        lessonId,
        learner,
        localDate,
        zone,
        fixture.simplified,
        releaseId,
        instant,
        completed ? instant : null,
        section,
        section && v7(),
      ],
    );
    await db.pool.query(
      `insert into unwash.lesson_items (lesson_id, position, character_id)
       select $1, place, id from unnest($2::text[]) with ordinality as item(id, place)`,
      [lessonId, [...new Set([...learned, ...known, ...unknown])]],
    );
    await db.pool.query(
      'insert into unwash.lesson_warmups (lesson_id, items) values ($1, $2)',
      [
        lessonId,
        JSON.stringify(
          warmup.map((characterId) => ({
            characterId,
            releaseId,
            eventId: '0',
          })),
        ),
      ],
    );
    for (const [chosen, kind, reason] of [
      [warmupSentBack, 'character_requeued', null],
      [known, 'marked_already_known', null],
      [learned, 'character_learned', null],
      [[...unknown, ...unknownEarlier], 'character_requeued', 'context'],
    ] as const)
      await db.pool.query(
        `insert into unwash.learning_events (lesson_id, character_id, kind, reason, occurred_at)
         select $1, id, $3, $4, $5 from unnest($2::text[]) as id`,
        [lessonId, chosen, kind, reason, instant],
      );
    await setState(learner, 'learned', [...learned, ...known]);
    await setState(learner, 'queued', [
      ...unknown,
      ...unknownEarlier,
      ...warmupSentBack,
    ]);
    return lessonId;
  }

  async function insertRelease(
    suffix: string,
    hash: string,
    extraMilestone = false,
  ) {
    const snapshot = structuredClone(reviewed.snapshot);
    if (suffix) {
      snapshot.release.releaseId = v7();
      snapshot.release.version = 'weekly.2';
      for (const character of snapshot.characters) character.gloss += suffix;
    }
    if (extraMilestone) {
      snapshot.release.version = 'weekly.settings';
      const original = snapshot.milestones[0]!;
      const covered = new Set(original.characterIds);
      snapshot.milestones.push({
        ...original,
        id: 'read-platform-notices',
        goal: 'Read platform notices',
        characterIds: snapshot.characters
          .filter(({ id }) => !covered.has(id))
          .slice(0, 10)
          .map(({ id }) => id),
      });
    }
    const { releaseId, version } = snapshot.release;
    await db.pool.query(
      `insert into unwash.curriculum_releases (id, track_id, version, snapshot, content_hash, publication_evidence)
       values ($1, $2, $3, $4, $5, jsonb_build_object('candidateHash', $5::text, 'reportHash', repeat('b', 64), 'reviewer', 'local-test-fixture'))`,
      [releaseId, fixture.simplified, version, snapshot, hash],
    );
    return releaseId;
  }

  const activate = (releaseId: string) =>
    db.pool.query(
      `insert into unwash.active_curriculum_releases (track_id, release_id) values ($1, $2)
       on conflict (track_id) do update set release_id = excluded.release_id`,
      [fixture.simplified, releaseId],
    );

  async function openCards(learner: string, clock = sunday) {
    const opened = await openReview(database, learner, clock);
    if (opened.action !== 'review')
      throw new Error('Expected a review, not ' + opened.action);
    return opened.cards;
  }
  const cardIds = async (learner: string, clock = sunday) =>
    (await openCards(learner, clock)).map(({ characterId }) => characterId);

  const finish = (
    learner: string,
    sendBack: string[] = [],
    clock = sunday,
    operationId = v7(),
  ) =>
    completeReview(database, learner, { operationId, week, sendBack }, clock);

  const states = async (learner: string, chosen: string[]) =>
    Object.fromEntries(
      (
        await db.pool.query<{ id: string; state: string }>(
          'select character_id as id, state from unwash.user_characters where user_id = $1 and character_id = any($2)',
          [learner, chosen],
        )
      ).rows.map(({ id, state }) => [id, state]),
    );
  const rowCount = async (table: string, learner: string) =>
    (
      await db.pool.query(`select 1 from unwash.${table} where user_id = $1`, [
        learner,
      ])
    ).rowCount;

  function call(
    procedure: string,
    input: object,
    auth: string,
    method: 'GET' | 'POST' = 'POST',
  ) {
    const payload = JSON.stringify(input);
    return app.request(
      '/api/trpc/' +
        procedure +
        (method === 'GET' ? '?input=' + encodeURIComponent(payload) : ''),
      {
        method,
        headers: { authorization: auth, 'content-type': 'application/json' },
        ...(method === 'POST' ? { body: payload } : {}),
      },
      {
        APP_ENV: 'local',
        CLERK_AUTHORIZED_PARTIES: 'http://localhost:5173',
        CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
        CLERK_SECRET_KEY: 'sk_test_fixture',
        DATABASE_URL: 'postgresql://fixture.invalid/unwash',
      },
    );
  }

  beforeAll(async () => {
    db = await disposableDatabase();
    await runMigrations(db.connection, await loadMigrations());
    await seedFoundation(db.pool);
    reviewed = await compileRelease(
      root,
      join(root, 'releases', 'mandarin-simplified', 's04-transit-v1'),
    );
    ids = reviewed.snapshot.characters.map(({ id }) => id);
    await activate(await insertRelease('', reviewed.hash));
    for (const level of reviewed.snapshot.levels)
      await db.pool.query(
        `insert into unwash.levels (track_id, ordinal, code, label) values ($1, $2, $3, $4)
         on conflict (track_id, ordinal) do update set code = excluded.code, label = excluded.label`,
        [fixture.simplified, level.ordinal, level.code, level.label],
      );
    runtime = new Pool({ ...db.connection, options: '-c role=unwash_api' });
    database = drizzle(runtime);
    app = createApp({
      database: () => database,
      clock: sunday,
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

  it('links saved Sunday reports by their own date and counts completed lesson days', async () => {
    const learner = await seedLearner('user_history_owner', 'UTC');
    const other = await seedLearner('user_history_other', 'UTC');
    await seedLesson(learner, '2026-12-30', '2026-12-31T00:30Z', {
      learned: [ids[0]!],
    });
    await seedLesson(learner, '2026-12-31', '2026-12-31T12:00Z', {
      completed: false,
    });
    const reportSunday = at('2027-01-03T12:00Z');
    await openCards(learner, reportSunday);
    const { report } = await completeReview(
      database,
      learner,
      {
        operationId: v7(),
        week: '2026-12-28',
        sendBack: [],
      },
      reportSunday,
    );
    const weekday = at('2027-01-04T12:00Z');
    const january = await getActivityMonth(
      database,
      learner,
      { month: '2027-01' },
      weekday,
    );
    expect(january).toMatchObject({
      today: '2027-01-04',
      totalDaysLearned: 1,
      previousMonth: '2026-12',
      nextMonth: null,
      dates: expect.arrayContaining([
        {
          date: '2027-01-03',
          weekday: 7,
          state: 'review',
          reportWeek: '2026-12-28',
        },
      ]),
    });
    const december = await getActivityMonth(
      database,
      learner,
      { month: '2026-12' },
      weekday,
    );
    expect(december).toMatchObject({
      nextMonth: '2027-01',
      totalDaysLearned: 1,
    });
    expect(december.dates.slice(-2).map(({ state }) => state)).toEqual([
      'completed',
      'missed',
    ]);
    await expect(getReport(database, learner, '2026-12-28')).resolves.toEqual(
      report,
    );
    await expect(
      getReport(database, other, '2026-12-28'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it.each([
    [
      'UTC',
      'America/Los_Angeles',
      '2026-12-26T12:00Z',
      '2026-12-27T08:00:00.000Z',
      '2026-12-26',
      '2026-12-27',
    ],
    [
      'Pacific/Honolulu',
      'Pacific/Kiritimati',
      '2026-12-25T19:00Z',
      '2026-12-26T10:00:00.000Z',
      '2026-12-25',
      '2026-12-27',
    ],
    [
      'UTC',
      'America/Los_Angeles',
      '2026-03-08T12:00Z',
      '2026-03-09T07:00:00.000Z',
      '2026-03-08',
      '2026-03-09',
    ],
    [
      'UTC',
      'America/Los_Angeles',
      '2026-11-01T12:00Z',
      '2026-11-02T08:00:00.000Z',
      '2026-11-01',
      '2026-11-02',
    ],
  ])(
    'schedules %s to %s without opening a second learning day',
    async (source, destination, start, cutover, oldDate, nextDate) => {
      const learner = await seedLearner('user_timezone_' + v7(), source);
      const input = { operationId: v7(), timezone: destination };
      const [scheduled, otherTab] = await Promise.all([
        updateTimezone(database, learner, input, at(start)),
        updateTimezone(
          database,
          learner,
          { ...input, operationId: v7() },
          at(start),
        ),
      ]);
      expect(otherTab).toEqual(scheduled);
      expect(await rowCount('learning_timezone_changes', learner)).toBe(1);
      expect(scheduled).toEqual({
        timezone: source,
        pending: { timezone: destination, effectiveAt: cutover },
      });
      await expect(
        updateTimezone(database, learner, input, at(cutover)),
      ).resolves.toEqual(scheduled);
      await expect(
        updateTimezone(
          database,
          learner,
          { ...input, timezone: 'Asia/Tokyo' },
          at(start),
        ),
      ).rejects.toMatchObject({ code: 'OPERATION_ID_CONFLICT' });
      await expect(
        updateTimezone(
          database,
          learner,
          { operationId: v7(), timezone: 'Asia/Tokyo' },
          at(start),
        ),
      ).rejects.toMatchObject({ message: 'TIMEZONE_CHANGE_PENDING' });
      const before = () => new Date(Date.parse(cutover) - 1);
      expect(await getDashboard(database, learner, before)).toMatchObject({
        localDate: oldDate,
        timezone: source,
        nextUnlock: cutover,
      });
      expect(await getDashboard(database, learner, at(cutover))).toMatchObject({
        localDate: nextDate,
        timezone: destination,
      });
      if (source === 'Pacific/Honolulu') {
        const month = await getActivityMonth(
          database,
          learner,
          { month: '2026-12' },
          at(cutover),
        );
        expect(month.dates).toContainEqual({
          date: '2026-12-26',
          weekday: 6,
          reportWeek: null,
          state: 'open',
        });
      }
      if (nextDate === '2026-12-27')
        await expect(
          getToday(database, learner, { operationId: v7() }, at(cutover)),
        ).resolves.toEqual({ action: 'sunday' });
    },
  );

  it('accepts a practice pass and Sunday review opened before a timezone cutover', async () => {
    const learner = await seedLearner('user_timezone_inflight', 'UTC');
    const other = await seedLearner('user_timezone_other', 'UTC');
    const [character] = ids;
    await seedLesson(learner, '2026-03-07', '2026-03-07T20:00Z', {
      learned: [character!],
    });
    await openCards(learner, sunday);
    const deck = await getWeekDeck(database, learner, sunday);
    if (deck.action !== 'deck') throw new Error('Expected a deck.');
    const change = { operationId: v7(), timezone: 'Asia/Tokyo' };
    await updateTimezone(database, learner, change, sunday);
    const foreign = { operationId: v7(), timezone: 'Asia/Tokyo' };
    await updateTimezone(database, other, foreign, sunday);
    const after = at('2026-03-09T12:00Z');
    const pass = {
      operationId: v7(),
      periodId: deck.periodId,
      week: deck.week,
      attempts: [{ characterId: character!, result: 'got_it' as const }],
    };
    await expect(
      recordPass(
        database,
        learner,
        { ...pass, periodId: foreign.operationId },
        after,
      ),
    ).rejects.toMatchObject({ message: 'INVALID_PRACTICE_CARD' });
    await expect(recordPass(database, learner, pass, after)).resolves.toEqual({
      recorded: 1,
    });
    const saved = await finish(learner, [], after);
    await expect(getReport(database, learner, week)).resolves.toEqual(
      saved.report,
    );
  });

  it('saves bundle size and ranking for the next assignment and keeps the open lesson snapshot', async () => {
    const learner = await seedLearner('user_preferences_p4e', 'UTC');
    expect(
      (
        await call(
          'settings.updateBundleSize',
          {
            operationId: v7(),
            pace: 10,
            pronunciation: 'zhuyin',
          },
          'user_preferences_p4e',
        )
      ).status,
    ).toBe(400);
    const settingsRelease = await insertRelease(
      ' settings',
      '9'.repeat(64),
      true,
    );
    await activate(settingsRelease);
    try {
      const settings = await getSettings(database, learner);
      if (!settings.ranking) throw new Error('Expected active milestones.');
      const { releaseId, milestones } = settings.ranking;
      const initial = milestones.map(({ id }) => id);
      expect(initial.length).toBeGreaterThan(1);
      await expect(
        reorderMilestones(database, learner, {
          operationId: v7(),
          releaseId: reviewed.snapshot.release.releaseId,
          ranking: initial,
        }),
      ).rejects.toMatchObject({ message: 'STALE_MILESTONE_RELEASE' });
      await db.pool.query(
        `insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved)
       values ($1, $2, $3, $4, true)`,
        [learner, fixture.simplified, releaseId, v7()],
      );
      await reorderMilestones(database, learner, {
        operationId: v7(),
        releaseId,
        ranking: initial,
      });
      const monday = at('2026-03-02T09:00Z');
      const opened = await getToday(
        database,
        learner,
        { operationId: v7() },
        monday,
      );
      if (opened.action !== 'lesson')
        throw new Error('Expected an assigned lesson.');
      const lesson = await findLesson(database, learner, {
        id: opened.lesson.id,
      });
      const account = await loadLearningAccount(database, learner);
      const originalReplacement = (
        await selectQueue(database, learner, account, lesson)
      )?.candidates[0]?.id;
      expect(originalReplacement).toBeTruthy();
      await db.pool.query(
        'update unwash.lesson_instances set milestone_order = null where id = $1',
        [opened.lesson.id],
      );
      const changed = [...initial].reverse();
      const size = { operationId: v7(), pace: 10 };
      await updateBundleSize(database, learner, size);
      await expect(updateBundleSize(database, learner, size)).resolves.toEqual({
        pace: 10,
      });
      await expect(
        reorderMilestones(database, learner, {
          operationId: v7(),
          releaseId,
          ranking: [initial[0]!, initial[0]!],
        }),
      ).rejects.toMatchObject({ message: 'INVALID_MILESTONE_RANKING' });
      await reorderMilestones(database, learner, {
        operationId: v7(),
        releaseId,
        ranking: changed,
      });
      const protectedLesson = await findLesson(database, learner, {
        id: opened.lesson.id,
      });
      expect(
        (await selectQueue(database, learner, account, protectedLesson))
          ?.candidates[0]?.id,
      ).toBe(originalReplacement);
      const resumed = await getToday(
        database,
        learner,
        { operationId: v7() },
        monday,
      );
      expect(resumed).toMatchObject({ lesson: { id: opened.lesson.id } });
      const tuesday = await getToday(
        database,
        learner,
        { operationId: v7() },
        at('2026-03-03T09:00Z'),
      );
      if (tuesday.action !== 'lesson')
        throw new Error('Expected a new lesson.');
      const { rows } = await db.pool.query(
        `select milestone_order, (select count(*)::int from unwash.lesson_items where lesson_id = lesson.id) as size
       from unwash.lesson_instances lesson where user_id = $1 order by local_date`,
        [learner],
      );
      expect(rows).toEqual([
        { milestone_order: initial, size: 5 },
        { milestone_order: changed, size: 10 },
      ]);
    } finally {
      await activate(reviewed.snapshot.release.releaseId);
    }
  });

  it.each([
    // The week in which clocks go forward, then the one in which they go back.
    [zone, '2026-03-02T08:00Z', '2026-03-09T07:00Z', '2026-03-02'],
    [zone, '2026-10-26T07:00Z', '2026-11-02T08:00Z', '2026-10-26'],
    ['Asia/Kathmandu', '2026-03-01T18:15Z', '2026-03-08T18:15Z', '2026-03-02'],
    [
      'Pacific/Kiritimati',
      '2026-03-01T10:00Z',
      '2026-03-08T10:00Z',
      '2026-03-02',
    ],
  ])(
    'uses the local week in %s from %s',
    async (timezone, start, end, monday) => {
      const learner = await seedLearner('week_' + v7(), timezone);
      const shift = (instant: string, seconds: number) =>
        new Date(Date.parse(instant) + seconds * 1000).toISOString();
      const day = (offset: number) =>
        new Date(Date.parse(monday) + offset * 86_400_000)
          .toISOString()
          .slice(0, 10);
      const [before, first, last, after] = ids as [
        string,
        string,
        string,
        string,
      ];
      await seedLesson(learner, day(-1), shift(start, -1), {
        learned: [before],
      });
      await seedLesson(learner, day(0), start, { learned: [first] });
      // Saturday's lesson, finished one second before Sunday ends.
      await seedLesson(learner, day(5), shift(end, -1), { learned: [last] });
      const lastSecond = at(shift(end, -1));
      expect(await cardIds(learner, lastSecond)).toEqual([first, last]);
      expect(await openReview(database, learner, at(end))).toEqual({
        action: 'not_sunday',
      });
      await seedLesson(learner, day(7), end, { learned: [after] });
      const { report } = await completeReview(
        database,
        learner,
        { operationId: v7(), week: monday, sendBack: [] },
        lastSecond,
      );
      expect(report).toMatchObject({
        schemaVersion: 1,
        weekStart: monday,
        weekEnd: day(6),
        daysPracticed: 2,
        charactersLearned: 2,
        charactersReviewed: 2,
        charactersSentBack: 0,
      });
    },
  );

  it('reviews each learned character once and saves the agreed counts', async () => {
    const learner = await seedLearner('user_weekly_full');
    const [a, b, c, d, e, f, g, h, older, olderKnown, viaReading] = ids as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
    const newer = await insertRelease(' (newer)', 'c'.repeat(64));
    // Last Saturday's characters appear in Monday's warmup.
    await seedLesson(learner, '2026-02-28', '2026-02-28T18:00Z', {
      learned: [older, olderKnown, viaReading],
    });
    await seedLesson(learner, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a, b],
      known: [c],
      unknown: [d],
      unknownEarlier: [viaReading],
      warmup: [older, olderKnown],
      warmupSentBack: [older],
    });
    // B was sent back and learned again from a newer release.
    await seedLesson(learner, '2026-03-04', '2026-03-04T18:00Z', {
      learned: [b, e],
      warmup: [a, b, c],
      releaseId: newer,
    });
    // An unfinished lesson: G is already learned. Its warmup was not completed.
    await seedLesson(learner, '2026-03-06', '2026-03-06T18:00Z', {
      known: [g],
      unknown: [],
      warmup: [f],
      completed: false,
      section: null,
    });
    await setState(learner, 'assigned', [h]);
    // E was sent back from the library and B by a practice decision.
    await db.pool.query(
      `insert into unwash.character_requeues (user_id, operation_id, track_id, character_id, source, occurred_at) values
        ($1, $2, $5, $3, 'library', '2026-03-05T18:00Z'), ($1, $2, $5, $4, 'practice', '2026-03-03T18:00Z'),
        ($1, $6, $5, $3, 'library', '2026-02-27T18:00Z')`,
      [learner, v7(), e, b, fixture.simplified, v7()],
    );
    await setState(learner, 'queued', [e]);
    // Practice on a day with a lesson, a day without one, and the week before.
    for (const instant of [
      '2026-03-04T19:00Z',
      '2026-03-05T19:00Z',
      '2026-03-01T19:00Z',
    ])
      await db.pool.query(
        `insert into unwash.practice_attempts (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
         values ($1, $2, 1, $3, $4, 'today', 'got_it', $5)`,
        [learner, v7(), fixture.simplified, a, instant],
      );
    const milestone = reviewed.snapshot.milestones[0]!;
    const next = reviewed.snapshot.milestones[1];
    await db.pool.query(
      'insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved) values ($1, $2, $3, $4, true)',
      [learner, fixture.simplified, reviewed.snapshot.release.releaseId, v7()],
    );
    for (const [rank, chosen] of [milestone, ...(next ? [next] : [])].entries())
      await db.pool.query(
        'insert into unwash.user_milestone_priorities (user_id, milestone_id, rank) values ($1, $2, $3)',
        [learner, chosen.id, rank + 1],
      );
    await db.pool.query(
      `insert into unwash.user_milestone_completions (user_id, milestone_id, lesson_id, rank, completed_at)
       select $1, $2, id, 1, completed_at from unwash.lesson_instances where user_id = $1 and local_date = '2026-03-04'`,
      [learner, milestone.id],
    );

    const cards = await openCards(learner);
    expect(cards.map(({ characterId }) => characterId)).toEqual([c, a, b, g]);
    expect(cards.map(({ gloss }) => gloss.endsWith(' (newer)'))).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(cards.every(({ requeued }) => !requeued)).toBe(true);

    const dashboard = () => getDashboard(database, learner, sunday);
    expect(await dashboard()).toMatchObject({
      action: 'sunday',
      weeklyReportSaved: false,
    });
    const saved = await finish(learner, [c, a, c]);
    expect(saved).toMatchObject({
      created: true,
      report: {
        // Monday, Wednesday, and practice on Thursday.
        daysPracticed: 3,
        // A, B, C, E, and G. B counts once and D was never learned.
        charactersLearned: 5,
        // Four review cards and two from Monday's warmup.
        charactersReviewed: 6,
        // A and C now, E, B, one in warmup, and one in reading. Not D.
        charactersSentBack: 6,
        milestonesReached: [{ id: milestone.id, goal: milestone.goal }],
      },
    });
    const inRange = (await dashboard()) as {
      progress: { learned: number; target: number };
    };
    expect(saved.report.progress).toMatchObject({
      learned: inRange.progress.learned,
      target: inRange.progress.target,
    });
    expect(await dashboard()).toMatchObject({ weeklyReportSaved: true });
    expect(await states(learner, [a, b, c, g])).toEqual({
      [a]: 'queued',
      [b]: 'learned',
      [c]: 'queued',
      [g]: 'learned',
    });
    expect(
      (
        await db.pool.query(
          "select character_id as id from unwash.character_requeues where user_id = $1 and source = 'sunday' order by id",
          [learner],
        )
      ).rows,
    ).toEqual([a, c].sort().map((id) => ({ id })));

    // Nothing after this changes the report.
    await sendBackToLearn(database, learner, {
      operationId: v7(),
      characterId: b,
    });
    const active = await db.pool.query<{ release_id: string }>(
      'select release_id from unwash.active_curriculum_releases where track_id = $1',
      [fixture.simplified],
    );
    await activate(newer);
    try {
      expect(await openReview(database, learner, sunday)).toEqual({
        action: 'report',
        report: saved.report,
      });
    } finally {
      await activate(active.rows[0]!.release_id);
    }
    for (const change of [
      "update unwash.weekly_reports set report = '{}'",
      'delete from unwash.weekly_reports',
    ])
      await expect(runtime.query(change)).rejects.toThrow(/permission denied/);
    // The week's practice deck is separate and still open.
    expect((await getWeekDeck(database, learner, sunday)).action).toBe('deck');
  });

  it('keeps the first card list and assigns nothing on Sunday', async () => {
    const learner = await seedLearner('user_weekly_stable');
    const [a, b, c] = ids as [string, string, string];
    await seedLesson(learner, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a, b],
    });
    const opened = await Promise.all([openCards(learner), openCards(learner)]);
    expect(opened[0]).toEqual(opened[1]);
    // Saturday's lesson finishes late and A is sent back from the library.
    await seedLesson(learner, '2026-03-07', '2026-03-08T18:30Z', {
      learned: [c],
    });
    await sendBackToLearn(database, learner, {
      operationId: v7(),
      characterId: a,
    });
    expect(
      (await openCards(learner)).map(({ characterId, requeued }) => [
        characterId,
        requeued,
      ]),
    ).toEqual([
      [a, true],
      [b, false],
    ]);
    expect(
      await getToday(database, learner, { operationId: v7() }, sunday),
    ).toEqual({ action: 'sunday' });
    expect(await rowCount('lesson_instances', learner)).toBe(2);
    // A is already back, so asking again does not record it twice.
    await finish(learner, [a]);
    expect(await rowCount('character_requeues', learner)).toBe(1);
  });

  it('saves once across retries and devices', async () => {
    const learner = await seedLearner('user_weekly_twice');
    const [a, b] = ids as [string, string];
    await seedLesson(learner, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a, b],
    });
    await openCards(learner);
    const operationId = v7();
    const retries = await Promise.all([
      finish(learner, [a], sunday, operationId),
      finish(learner, [a], sunday, operationId),
    ]);
    expect(retries[0]).toEqual(retries[1]);
    expect(retries[0]!.report.charactersSentBack).toBe(1);
    expect(await finish(learner, [b])).toEqual({
      action: 'report',
      created: false,
      report: retries[0]!.report,
    });
    expect((await states(learner, [b]))[b]).toBe('learned');
    await expect(finish(learner, [b], sunday, operationId)).rejects.toThrow(
      'OPERATION_ID_CONFLICT',
    );

    const devices = await seedLearner('user_weekly_devices');
    await seedLesson(devices, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a, b],
    });
    await openCards(devices);
    const both = await Promise.all([
      finish(devices, [a]),
      finish(devices, [b]),
    ]);
    expect(both.map(({ created }) => created).sort()).toEqual([false, true]);
    expect(both[0]!.report).toEqual(both[1]!.report);
    expect(await rowCount('weekly_reports', devices)).toBe(1);
    expect(await rowCount('character_requeues', devices)).toBe(1);
  });

  it('undoes everything when the save fails', async () => {
    const learner = await seedLearner('user_weekly_rollback');
    const [a] = ids as [string];
    await seedLesson(learner, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a],
    });
    await openCards(learner);
    const operationId = v7();
    await db.pool.query(`
      create function unwash.fail_report() returns trigger language plpgsql as $$
      begin raise exception 'test rollback'; end $$;
      create trigger fail_report before insert on unwash.weekly_reports
      for each row execute function unwash.fail_report()
    `);
    try {
      await expect(finish(learner, [a], sunday, operationId)).rejects.toThrow();
    } finally {
      await db.pool.query(
        'drop trigger fail_report on unwash.weekly_reports; drop function unwash.fail_report()',
      );
    }
    expect((await states(learner, [a]))[a]).toBe('learned');
    expect(await rowCount('character_requeues', learner)).toBe(0);
    expect(await rowCount('weekly_reviews', learner)).toBe(1);
    expect((await finish(learner, [a], sunday, operationId)).created).toBe(
      true,
    );
  });

  it('accepts a review opened on Sunday until Monday ends', async () => {
    const [a, b, c] = ids as [string, string, string];
    const mondayNight = at('2026-03-10T06:59:59Z');
    const tuesday = at('2026-03-10T07:00:00Z');
    const learner = await seedLearner('user_weekly_midnight');
    await seedLesson(learner, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a, b],
    });
    await openCards(learner);
    await expect(finish(learner, [], tuesday)).rejects.toThrow('REVIEW_CLOSED');
    // Monday's lesson belongs to the next week. It also teaches B again.
    await seedLesson(learner, '2026-03-09', '2026-03-09T18:00Z', {
      learned: [b, c],
    });
    const { report } = await finish(learner, [a, b], mondayNight);
    expect(report).toMatchObject({
      weekStart: week,
      daysPracticed: 1,
      charactersLearned: 2,
      charactersReviewed: 2,
      charactersSentBack: 1,
    });
    expect(await states(learner, [a, b])).toEqual({
      [a]: 'queued',
      [b]: 'learned',
    });

    // That send back was recorded on Monday but is not counted again.
    const nextSunday = at('2026-03-15T18:00Z');
    await db.pool.query(
      "update unwash.character_requeues set occurred_at = '2026-03-09T18:00Z' where user_id = $1",
      [learner],
    );
    expect(await cardIds(learner, nextSunday)).toEqual([b, c]);
    const later = await completeReview(
      database,
      learner,
      { operationId: v7(), week: '2026-03-09', sendBack: [] },
      nextSunday,
    );
    expect(later.report).toMatchObject({
      charactersLearned: 2,
      charactersSentBack: 0,
    });
    expect(await rowCount('weekly_reports', learner)).toBe(2);

    // A review that was never opened has no catch-up.
    const skipped = await seedLearner('user_weekly_skipped');
    await seedLesson(skipped, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a],
    });
    await expect(finish(skipped, [], mondayNight)).rejects.toThrow(
      'REVIEW_NOT_OPEN',
    );
  });

  it('separates an empty week from one that was all sent back', async () => {
    const [a, b] = ids as [string, string];
    const empty = await seedLearner('user_weekly_empty');
    await seedLesson(empty, '2026-03-02', '2026-03-02T18:00Z', {
      unknown: [a],
    });
    expect(await openReview(database, empty, sunday)).toEqual({
      action: 'empty',
    });
    await expect(finish(empty)).rejects.toThrow('REVIEW_NOT_OPEN');
    expect(await rowCount('weekly_reviews', empty)).toBe(0);
    expect(await rowCount('weekly_reports', empty)).toBe(0);

    const returned = await seedLearner('user_weekly_returned');
    await seedLesson(returned, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a, b],
    });
    const occurred = '2026-03-05T18:00Z';
    for (const characterId of [a, b])
      await sendBackToLearn(database, returned, {
        operationId: v7(),
        characterId,
      });
    await db.pool.query(
      'update unwash.character_requeues set occurred_at = $2 where user_id = $1',
      [returned, occurred],
    );
    expect(await cardIds(returned)).toEqual([]);
    expect((await finish(returned)).report).toMatchObject({
      daysPracticed: 1,
      charactersLearned: 2,
      charactersReviewed: 0,
      charactersSentBack: 2,
    });

    const unset = await seedLearner('user_weekly_no_zone', null);
    expect(await openReview(database, unset, sunday)).toEqual({
      action: 'timezone_required',
    });
  });

  it('keeps each learner to their own review', async () => {
    const [a, b] = ids as [string, string];
    const owner = await seedLearner('user_weekly_owner');
    const other = await seedLearner('user_weekly_other');
    await seedLesson(owner, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [a, b],
    });
    await seedLesson(other, '2026-03-02', '2026-03-02T18:00Z', {
      learned: [b],
    });
    const complete = (sendBack: string[], monday = week) => ({
      operationId: v7(),
      week: monday,
      sendBack,
    });
    for (const [procedure, input] of [
      ['weekly.openReview', {}],
      ['weekly.completeReview', complete([])],
    ] as const) {
      expect((await call(procedure, input, '')).status).toBe(401);
      expect(
        (await call(procedure, input, 'user_fixture_deleted')).status,
      ).toBe(401);
      expect((await call(procedure, input, 'user_weekly_missing')).status).toBe(
        409,
      );
    }
    expect(
      (await call('weekly.openReview', {}, 'user_weekly_owner')).status,
    ).toBe(200);
    // The other learner has not opened a review, then may only pick their own cards.
    expect(
      (await call('weekly.completeReview', complete([a]), 'user_weekly_other'))
        .status,
    ).toBe(409);
    expect(
      (await call('weekly.openReview', {}, 'user_weekly_other')).status,
    ).toBe(200);
    expect(
      (await call('weekly.completeReview', complete([a]), 'user_weekly_other'))
        .status,
    ).toBe(400);
    expect(
      (
        await call(
          'weekly.completeReview',
          complete([], '2026-03-03'),
          'user_weekly_owner',
        )
      ).status,
    ).toBe(400);
    expect(
      (await call('weekly.completeReview', complete([b]), 'user_weekly_other'))
        .status,
    ).toBe(200);
    expect(await states(owner, [a, b])).toEqual({
      [a]: 'learned',
      [b]: 'learned',
    });
    expect(await rowCount('weekly_reports', owner)).toBe(0);
    const reopened = await call('weekly.openReview', {}, 'user_weekly_owner');
    expect(await reopened.json()).toMatchObject({
      result: { data: { action: 'review' } },
    });
  });

  it('scopes lesson and practice actions and account reads to the session owner', async () => {
    const ownerSubject = 'user_p5_owner';
    const otherSubject = 'user_p5_other';
    const owner = await seedLearner(ownerSubject);
    await seedLearner(otherSubject);
    const characterId = ids[0]!;
    const lessonId = await seedLesson(owner, week, '2026-03-02T18:00Z', {
      learned: [characterId],
    });
    await openCards(owner);
    await finish(owner);
    await updateBundleSize(database, owner, { operationId: v7(), pace: 10 });

    for (const [procedure, input, status] of [
      ['lesson.getSession', { lessonId }, 404],
      ['weekly.getReport', { week }, 404],
    ] as const) {
      expect((await call(procedure, input, ownerSubject, 'GET')).status).toBe(
        200,
      );
      expect((await call(procedure, input, otherSubject, 'GET')).status).toBe(
        status,
      );
    }
    const settings = await call('settings.get', {}, otherSubject, 'GET');
    expect(await settings.json()).toMatchObject({
      result: { data: { pace: 5 } },
    });
    const deck = await call('practice.getAllDeck', {}, otherSubject, 'GET');
    expect(await deck.json()).toMatchObject({
      result: { data: { cards: [] } },
    });

    const pass = {
      operationId: v7(),
      week,
      attempts: [{ characterId, result: 'got_it' }],
    };
    expect((await call('practice.recordPass', pass, ownerSubject)).status).toBe(
      200,
    );
    expect((await call('practice.recordPass', pass, otherSubject)).status).toBe(
      400,
    );
    expect(
      (
        await call(
          'library.sendBackToLearn',
          { operationId: v7(), characterId },
          otherSubject,
        )
      ).status,
    ).toBe(409);
    expect(await states(owner, [characterId])).toEqual({
      [characterId]: 'learned',
    });
    const receipts = await db.pool.query(
      'select user_id, result from unwash.operation_idempotency where operation_id = $1',
      [pass.operationId],
    );
    expect(receipts.rows).toEqual([
      { user_id: owner, result: { recorded: 1 } },
    ]);
  });

  it('limits fresh practice writes per learner while honoring matching retries', async () => {
    const subject = 'user_practice_budget';
    const separateSubject = 'user_practice_separate_budget';
    const learner = await seedLearner(subject);
    const separateLearner = await seedLearner(separateSubject);
    const characterId = ids[0]!;
    for (const id of [learner, separateLearner])
      await seedLesson(id, week, '2026-03-02T18:00Z', {
        learned: [characterId],
      });

    const pass = () => ({
      operationId: v7(),
      week,
      attempts: [{ characterId, result: 'got_it' }],
    });
    const first = pass();
    expect((await call('practice.recordPass', first, subject)).status).toBe(
      200,
    );
    for (let i = 1; i < 59; i += 1)
      expect((await call('practice.recordPass', pass(), subject)).status).toBe(
        200,
      );

    const boundary = await Promise.all([
      call('practice.recordPass', pass(), subject),
      call('practice.recordPass', pass(), subject),
    ]);
    expect(boundary.map(({ status }) => status).sort()).toEqual([200, 429]);
    expect((await call('practice.recordPass', first, subject)).status).toBe(
      200,
    );
    expect(
      (await call('practice.recordPass', pass(), separateSubject)).status,
    ).toBe(200);
    expect(await rowCount('operation_idempotency', learner)).toBe(60);
    expect(await rowCount('operation_idempotency', separateLearner)).toBe(1);
  });
});
