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
import { getWeekDeck, recordPass } from '../src/practice';
import {
  getSettings,
  reorderMilestones,
  updateBundleSize,
  updateTimezone,
} from '../src/settings';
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

describe.runIf(Boolean(testDatabaseUrl))(
  'Activity history, settings and access',
  () => {
    let db: Awaited<ReturnType<typeof disposableDatabase>>;
    let runtime: Pool;
    let database: ReturnType<typeof getDatabase>;
    let app: ReturnType<typeof createApp>;
    let reviewed: Awaited<ReturnType<typeof compileRelease>>;
    let ids: string[];

    async function seedLearner(
      clerkId: string,
      timezone: string | null = zone,
    ) {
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

    async function setLearned(learner: string, chosen: string[]) {
      await db.pool.query(
        `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
        [learner, fixture.simplified, chosen],
      );
    }

    /** Adds one lesson with its events at the given instant. */
    async function seedLesson(
      learner: string,
      localDate: string,
      instant: string,
      {
        learned = [],
        completed = true,
      }: { learned?: string[]; completed?: boolean },
    ) {
      const lessonId = v7();
      await db.pool.query(
        `insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at,
         completed_at, current_section, checkpoint_revision)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'read', $9)`,
        [
          lessonId,
          learner,
          localDate,
          zone,
          fixture.simplified,
          reviewed.snapshot.release.releaseId,
          instant,
          completed ? instant : null,
          v7(),
        ],
      );
      await db.pool.query(
        `insert into unwash.lesson_items (lesson_id, position, character_id)
       select $1, place, id from unnest($2::text[]) with ordinality as item(id, place)`,
        [lessonId, learned],
      );
      await db.pool.query(
        `insert into unwash.learning_events (lesson_id, character_id, kind, occurred_at)
       select $1, id, 'character_learned', $3 from unnest($2::text[]) as id`,
        [lessonId, learned, instant],
      );
      await setLearned(learner, learned);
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
        await db.pool.query(
          `select 1 from unwash.${table} where user_id = $1`,
          [learner],
        )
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

    it('counts completed lesson days and marks a Sunday missed only once Sundays have lessons', async () => {
      const learner = await seedLearner('user_history_owner', 'UTC');
      await seedLesson(learner, '2026-12-30', '2026-12-31T00:30Z', {
        learned: [ids[0]!],
      });
      await seedLesson(learner, '2026-12-31', '2026-12-31T12:00Z', {
        completed: false,
      });
      await seedLesson(learner, '2027-01-03', '2027-01-03T12:00Z', {
        learned: [ids[1]!],
      });
      const monday = at('2027-01-11T12:00Z');
      const january = await getActivityMonth(
        database,
        learner,
        { month: '2027-01' },
        monday,
      );
      expect(january).toMatchObject({
        today: '2027-01-11',
        totalDaysLearned: 2,
        previousMonth: '2026-12',
        nextMonth: null,
        dates: expect.arrayContaining([
          { date: '2027-01-03', weekday: 7, state: 'completed' },
          { date: '2027-01-10', weekday: 7, state: 'missed' },
        ]),
      });
      const december = await getActivityMonth(
        database,
        learner,
        { month: '2026-12' },
        monday,
      );
      expect(december).toMatchObject({
        nextMonth: '2027-01',
        totalDaysLearned: 2,
      });
      // No Sunday lesson was offered on the 27th, so it was not missed.
      expect(december.dates.slice(-6).map(({ state }) => state)).toEqual([
        'missed',
        'open',
        'missed',
        'missed',
        'completed',
        'missed',
      ]);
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
        expect(
          await getDashboard(database, learner, at(cutover)),
        ).toMatchObject({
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
            state: 'open',
          });
        }
        await expect(
          getToday(database, learner, { operationId: v7() }, at(cutover)),
        ).resolves.toMatchObject({
          action: 'lesson',
          lesson: { localDate: nextDate },
        });
      },
    );

    it('accepts a practice pass opened before a timezone cutover', async () => {
      const learner = await seedLearner('user_timezone_inflight', 'UTC');
      const other = await seedLearner('user_timezone_other', 'UTC');
      const [character] = ids;
      await seedLesson(learner, '2026-03-07', '2026-03-07T20:00Z', {
        learned: [character!],
      });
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
      await expect(recordPass(database, learner, pass, after)).resolves.toEqual(
        {
          recorded: 1,
        },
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
        await expect(
          updateBundleSize(database, learner, size),
        ).resolves.toEqual({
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

    it('scopes lesson and practice actions and account reads to the session owner', async () => {
      const ownerSubject = 'user_p5_owner';
      const otherSubject = 'user_p5_other';
      const owner = await seedLearner(ownerSubject);
      await seedLearner(otherSubject);
      const characterId = ids[0]!;
      const lessonId = await seedLesson(owner, week, '2026-03-02T18:00Z', {
        learned: [characterId],
      });
      await updateBundleSize(database, owner, { operationId: v7(), pace: 10 });

      const session = (subject: string) =>
        call('lesson.getSession', { lessonId }, subject, 'GET');
      expect((await session(ownerSubject)).status).toBe(200);
      expect((await session(otherSubject)).status).toBe(404);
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
      expect(
        (await call('practice.recordPass', pass, ownerSubject)).status,
      ).toBe(200);
      expect(
        (await call('practice.recordPass', pass, otherSubject)).status,
      ).toBe(400);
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
        expect(
          (await call('practice.recordPass', pass(), subject)).status,
        ).toBe(200);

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
  },
);
