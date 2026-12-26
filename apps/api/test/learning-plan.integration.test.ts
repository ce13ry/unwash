import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compileRelease } from '../scripts/curriculum/compile';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import { getPlan } from '../src/learning-plan';
import {
  eligibleMilestones,
  isCompleteRanking,
} from '../src/learning-plan-rules';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

const milestones = [
  {
    id: 'read-first',
    goal: 'Read a short sign.',
    minLevel: 'hsk-1',
    maxLevel: 'hsk-1',
  },
  {
    id: 'read-second',
    goal: 'Read a simple message.',
    minLevel: 'hsk-2',
    maxLevel: 'hsk-2',
  },
  {
    id: 'read-third',
    goal: 'Read a longer notice.',
    minLevel: 'hsk-3',
    maxLevel: 'hsk-3',
  },
];
const transit = 'read-transit-signs';

it('includes exactly the contained intervals and accepts each complete permutation', () => {
  const intervals = Array.from({ length: 4 }, (_, index) => index + 1).flatMap(
    (min, index) =>
      Array.from({ length: 4 - index }, (_, offset) => ({
        id: `${min}-${min + offset}`,
        min,
        max: min + offset,
      })),
  );
  for (const { min, max } of intervals) {
    const eligible = eligibleMilestones(intervals, min, max);
    expect(eligible).toHaveLength(((max - min + 1) * (max - min + 2)) / 2);
    expect(
      eligible.every((entry) => entry.min >= min && entry.max <= max),
    ).toBe(true);
    const ids = eligible.map(({ id }) => id);
    for (let index = 0; index < ids.length; index++) {
      expect(
        isCompleteRanking(eligible, [
          ...ids.slice(index),
          ...ids.slice(0, index),
        ]),
      ).toBe(true);
    }
    expect(isCompleteRanking(eligible, ids.slice(1))).toBe(false);
    expect(isCompleteRanking(eligible, [ids[0]!, ...ids])).toBe(false);
    expect(isCompleteRanking(eligible, ['unknown', ...ids.slice(1)])).toBe(
      false,
    );
  }
  expect(isCompleteRanking([], [])).toBe(true);
});

describe.runIf(Boolean(testDatabaseUrl))('P1-C learning plan API', () => {
  let db: Awaited<ReturnType<typeof disposableDatabase>>;
  let runtime: Pool;
  let app: ReturnType<typeof createApp>;
  const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
  const bindings = {
    APP_ENV: 'local',
    CLERK_AUTHORIZED_PARTIES: 'http://localhost:5173',
    CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
    CLERK_SECRET_KEY: 'sk_test_fixture',
    DATABASE_URL: 'postgresql://fixture.invalid/unwash',
  };
  const simple = 'user_fixture_one';
  const traditional = 'user_fixture_two';
  const call = (procedure: string, input?: object, subject = simple) =>
    app.request(
      '/api/trpc/' +
        (procedure.includes('.') ? procedure : 'onboarding.' + procedure),
      {
        headers: {
          ...(subject ? { authorization: subject } : {}),
          ...(input ? { 'content-type': 'application/json' } : {}),
        },
        ...(input ? { method: 'POST', body: JSON.stringify(input) } : {}),
      },
      bindings,
    );
  type Plan = Awaited<ReturnType<typeof getPlan>>;
  async function result(response: Response): Promise<Plan> {
    expect(response.status).toBe(200);
    return ((await response.json()) as { result: { data: Plan } }).result.data;
  }
  const revision = (plan: Plan) => ({
    revision: plan.revision,
    placementRevision: plan.placementRevision,
    operationId: v7(),
  });

  beforeAll(async () => {
    db = await disposableDatabase();
    await runMigrations(db.connection, await loadMigrations());
    await seedFoundation(db.pool);
    for (const code of ['mandarin-simplified', 'mandarin-traditional']) {
      const simplified = code === 'mandarin-simplified';
      const trackId = simplified ? fixture.simplified : fixture.traditional;
      const userId = simplified ? fixture.learner : fixture.otherLearner;
      const release = await compileRelease(
        root,
        join(root, 'releases', code, 's04-transit-v1'),
      );
      const snapshot = release.snapshot;
      for (const { ordinal, code, label } of snapshot.levels) {
        await db.pool.query(
          `insert into unwash.levels(track_id, ordinal, code, label) values ($1, $2, $3, $4)
          on conflict (track_id, ordinal) do update set code = excluded.code, label = excluded.label`,
          [trackId, ordinal, code, label],
        );
      }
      const seeded = {
        ...snapshot,
        milestones: simplified
          ? [
              ...snapshot.milestones,
              ...milestones.map((milestone) => ({
                ...snapshot.milestones[0],
                ...milestone,
              })),
            ]
          : snapshot.milestones,
      };
      await db.pool.query(
        `insert into unwash.curriculum_releases(id, track_id, version, snapshot, content_hash, publication_evidence)
        values ($1, $2, $3, $4, $5, jsonb_build_object('candidateHash', $5::text, 'reportHash', repeat('c', 64), 'reviewer', 'test'))`,
        [
          snapshot.release.releaseId,
          trackId,
          snapshot.release.version,
          seeded,
          simplified ? 'a'.repeat(64) : release.hash,
        ],
      );
      await db.pool.query(
        'insert into unwash.active_curriculum_releases values ($1, $2)',
        [trackId, snapshot.release.releaseId],
      );
      const start = simplified ? 1 : 2;
      await db.pool.query(
        `update unwash.learning_profiles set start_level_ordinal = $1, placement_algorithm_version = 'transit-threshold-v1' where user_id = $2`,
        [start, userId],
      );
      await db.pool.query(
        `insert into unwash.diagnosis_sessions (user_id, track_id, release_id, content_version, algorithm_version, revision, answers, recommended_level, confirmed_at)
        values ($1, $2, $3, 'transit-sample-v1', 'transit-threshold-v1', $4, '{}', $5, now())`,
        [userId, trackId, snapshot.release.releaseId, v7(), start],
      );
      await db.pool.query(
        "update unwash.users set onboarding_status = 'in_progress' where id = $1",
        [userId],
      );
    }
    runtime = new Pool({ ...db.connection, options: '-c role=unwash_api' });
    const database = drizzle(runtime);
    app = createApp({
      database: () => database,
      verifyAuth: async (request) => {
        const subject = request.headers.get('authorization');
        return subject ? { subject } : null;
      },
    });
  });

  afterAll(async () => {
    await runtime?.end();
    await db?.close();
  });

  it('authorizes the plan, validates range and pace, and saves a complete ordered ranking', async () => {
    expect((await call('getPlan', undefined, '')).status).toBe(401);
    expect((await call('savePlan', {}, '')).status).toBe(401);
    expect((await call('rankMilestones', {}, '')).status).toBe(401);
    expect((await call('getPlan', undefined, 'user_no_placement')).status).toBe(
      409,
    );
    let state = await result(await call('getPlan'));
    expect(state).toMatchObject({
      start: { ordinal: 1 },
      ranking: null,
      target: null,
    });
    for (const [target, pace] of [
      [4, 5],
      [2, 4],
      [2, 11],
      [2, 5.5],
    ]) {
      expect(
        (await call('savePlan', { ...revision(state), target, pace })).status,
      ).toBe(400);
    }
    const settings = { ...revision(state), target: 2, pace: 5 };
    const competing = await Promise.all([
      call('savePlan', settings),
      call('savePlan', { ...settings, operationId: v7() }),
    ]);
    expect(competing.map(({ status }) => status).sort()).toEqual([200, 409]);
    state = await result(await call('getPlan'));
    expect(state.eligible.map(({ id }) => id)).toEqual([
      transit,
      'read-first',
      'read-second',
    ]);
    expect(
      (await call('rankMilestones', { ...revision(state), ranking: [transit] }))
        .status,
    ).toBe(400);
    expect(
      (
        await call('rankMilestones', {
          ...revision(state),
          ranking: [transit, transit, 'read-first'],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call('rankMilestones', {
          ...revision(state),
          ranking: [transit, 'read-first', 'read-third'],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call('rankMilestones', {
          ...revision(state),
          ranking: [transit, 'read-first', 'foreign-track-only'],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(
          'rankMilestones',
          {
            ...revision(state),
            ranking: [transit, 'read-first', 'read-second'],
          },
          traditional,
        )
      ).status,
    ).toBe(409);

    const ranking = ['read-second', 'read-first', transit];
    const ranked = { ...revision(state), ranking };
    const duplicates = await Promise.all([
      call('rankMilestones', ranked),
      call('rankMilestones', ranked),
    ]);
    expect(duplicates.map(({ status }) => status)).toEqual([200, 200]);
    state = await result(await call('getPlan'));
    expect(state.ranking).toEqual(ranking);
    expect(
      (await call('savePlan', { ...settings, operationId: v7() })).status,
    ).toBe(409);
    state = await result(
      await call('savePlan', { ...revision(state), target: 2, pace: 10 }),
    );
    expect(state).toMatchObject({ target: 2, pace: 10, ranking });
    expect(
      (
        await db.pool.query(
          'select count(*)::int as count from unwash.user_milestone_priorities',
        )
      ).rows,
    ).toEqual([{ count: 3 }]);

    state = await result(
      await call('savePlan', { ...revision(state), target: 3, pace: 10 }),
    );
    expect(state.ranking).toBeNull();
    expect(state.eligible.map(({ id }) => id)).toContain('read-third');
    expect(
      (
        await db.pool.query(
          'select count(*)::int as count from unwash.user_milestone_priorities',
        )
      ).rows,
    ).toEqual([{ count: 0 }]);
    expect(
      (
        await db.pool.query(
          `select onboarding_status, learning_started_at, placement_locked_at
      from unwash.users join unwash.learning_profiles on id = user_id where clerk_user_id = $1`,
          [simple],
        )
      ).rows,
    ).toEqual([
      {
        onboarding_status: 'in_progress',
        learning_started_at: null,
        placement_locked_at: null,
      },
    ]);
  });

  it('records an explicitly saved empty ranking and protects started profiles', async () => {
    let state = await result(await call('getPlan', undefined, traditional));
    expect(state.targets.map(({ ordinal }) => ordinal)).toEqual([2, 3]);
    expect(
      (
        await call(
          'savePlan',
          { ...revision(state), target: 1, pace: 5 },
          traditional,
        )
      ).status,
    ).toBe(400);
    state = await result(
      await call(
        'savePlan',
        { ...revision(state), target: 3, pace: 5 },
        traditional,
      ),
    );
    expect(state).toMatchObject({ ranking: null, eligible: [] });
    state = await result(
      await call(
        'rankMilestones',
        { ...revision(state), ranking: [] },
        traditional,
      ),
    );
    expect(state.ranking).toEqual([]);
    expect(
      (
        await call(
          'confirmOnboarding',
          { ...revision(state), preferenceRevision: state.preferenceRevision },
          traditional,
        )
      ).status,
    ).toBe(200);
    expect(
      await (await call('home.getReadiness', undefined, traditional)).json(),
    ).toMatchObject({ result: { data: { track: 'mandarin-traditional' } } });
    expect(
      (
        await call(
          'savePlan',
          { ...revision(state), target: 3, pace: 5 },
          traditional,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await call(
          'rankMilestones',
          { ...revision(state), ranking: [] },
          traditional,
        )
      ).status,
    ).toBe(409);
  });

  it('rolls back a failed completion, then commits one learning start across concurrent requests', async () => {
    const subject = 'user_final_confirmation';
    expect((await call('home.getReadiness', undefined, '')).status).toBe(401);
    expect((await call('confirmOnboarding', {}, '')).status).toBe(401);
    expect((await call('home.getReadiness', undefined, subject)).status).toBe(
      409,
    );
    expect(
      (await call('lesson.getToday', { operationId: v7() }, subject)).status,
    ).toBe(409);
    const {
      rows: [local],
    } = await db.pool.query<{ id: string }>(
      `update unwash.users set onboarding_status = 'in_progress' where clerk_user_id = $1 returning id`,
      [subject],
    );
    const userId = local!.id;
    await db.pool.query(
      `insert into unwash.learning_profiles (user_id, track_id, pronunciation_system, start_level_ordinal, placement_algorithm_version)
      values ($1, $2, 'pinyin', 1, 'transit-threshold-v1')`,
      [userId, fixture.simplified],
    );
    await db.pool.query(
      `insert into unwash.diagnosis_sessions (user_id, track_id, release_id, content_version, algorithm_version, revision, answers, recommended_level, confirmed_at)
      select $1, track_id, release_id, content_version, algorithm_version, $2, answers, recommended_level, now() from unwash.diagnosis_sessions where user_id = $3`,
      [userId, v7(), fixture.learner],
    );

    let plan = await result(await call('getPlan', undefined, subject));
    plan = await result(
      await call(
        'savePlan',
        { ...revision(plan), target: 2, pace: 7 },
        subject,
      ),
    );
    const finalInput = (plan: Plan) => ({
      ...revision(plan),
      preferenceRevision: plan.preferenceRevision,
    });
    expect(
      (await call('confirmOnboarding', finalInput(plan), subject)).status,
    ).toBe(409);
    plan = await result(
      await call(
        'rankMilestones',
        {
          ...revision(plan),
          ranking: plan.eligible.map(({ id }) => id).reverse(),
        },
        subject,
      ),
    );
    const confirmation = finalInput(plan);
    expect(
      (
        await call(
          'confirmOnboarding',
          { ...confirmation, operationId: v7(), preferenceRevision: v7() },
          subject,
        )
      ).status,
    ).toBe(409);
    expect(
      (await call('confirmOnboarding', confirmation, 'user_missing_plan'))
        .status,
    ).toBe(409);

    const readCommit = async () =>
      (
        await db.pool.query<{
          onboarding_status: string;
          learning_started_at: Date | null;
          placement_locked_at: Date | null;
        }>(
          `
      select u.onboarding_status, p.learning_started_at, p.placement_locked_at from unwash.users u join unwash.learning_profiles p on u.id = p.user_id where u.id = $1
    `,
          [userId],
        )
      ).rows[0]!;
    await db.pool
      .query(`create function unwash.fail_onboarding_confirmation() returns trigger language plpgsql as $$
      begin raise exception 'injected onboarding failure'; end; $$;
      create trigger fail_onboarding_confirmation before update on unwash.users
      for each row when (new.onboarding_status = 'completed') execute function unwash.fail_onboarding_confirmation()`);
    try {
      expect(
        (await call('confirmOnboarding', confirmation, subject)).status,
      ).toBe(500);
      expect(await readCommit()).toEqual({
        onboarding_status: 'in_progress',
        learning_started_at: null,
        placement_locked_at: null,
      });
      expect((await call('home.getReadiness', undefined, subject)).status).toBe(
        409,
      );
    } finally {
      await db.pool.query(
        'drop trigger fail_onboarding_confirmation on unwash.users',
      );
    }

    const confirmations = await Promise.all([
      call('confirmOnboarding', confirmation, subject),
      call('confirmOnboarding', confirmation, subject),
      call(
        'confirmOnboarding',
        { ...confirmation, operationId: v7() },
        subject,
      ),
    ]);
    for (const response of confirmations) {
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        result: { data: { completed: true } },
      });
    }
    const committed = await readCommit();
    expect(committed.onboarding_status).toBe('completed');
    expect(committed.learning_started_at).toBeInstanceOf(Date);
    expect(committed.placement_locked_at).toEqual(
      committed.learning_started_at,
    );
    expect(
      (await call('confirmOnboarding', confirmation, subject)).status,
    ).toBe(200);
    expect(await readCommit()).toEqual(committed);
    expect(
      await (await call('getState', undefined, subject)).json(),
    ).toMatchObject({ result: { data: { nextStep: 'home' } } });
    expect(
      await (await call('home.getReadiness', undefined, subject)).json(),
    ).toEqual({
      result: {
        data: {
          track: 'mandarin-simplified',
          pronunciation: 'pinyin',
          start: 'HSK 1',
          target: 'HSK 2',
          pace: 7,
        },
      },
    });
    expect(
      (await call('home.getReadiness', undefined, 'user_missing_plan')).status,
    ).toBe(409);

    expect((await call('getDiagnosis', undefined, subject)).status).toBe(409);
    expect((await call('getPlan', undefined, subject)).status).toBe(409);
    expect(
      (
        await call(
          'savePreferences',
          {
            operationId: v7(),
            revision: null,
            step: 'track',
            track: 'mandarin-traditional',
          },
          subject,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await call(
          'savePlan',
          { ...revision(plan), target: 3, pace: 8 },
          subject,
        )
      ).status,
    ).toBe(409);
    for (const statement of [
      'update unwash.learning_profiles set track_id = $2 where user_id = $1',
      'update unwash.learning_profiles set start_level_ordinal = 2 where user_id = $1',
      "update unwash.learning_profiles set placement_algorithm_version = 'different' where user_id = $1",
      'update unwash.learning_profiles set learning_started_at = null where user_id = $1',
    ]) {
      await expect(
        runtime.query(
          statement,
          statement.includes('$2') ? [userId, fixture.traditional] : [userId],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    }
    await runtime.query(
      'update unwash.learning_profiles set daily_bundle_size = 8 where user_id = $1',
      [userId],
    );
    expect(await readCommit()).toEqual(committed);
    expect(
      await (await call('home.getReadiness', undefined, subject)).json(),
    ).toMatchObject({ result: { data: { pace: 8 } } });
  });
});
