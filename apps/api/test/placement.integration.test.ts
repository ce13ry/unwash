import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compileRelease } from '../scripts/curriculum/compile';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import { getOnboardingState } from '../src/onboarding';
import { getDiagnosis } from '../src/placement';
import {
  acceptsAnswer,
  readPlacementContent,
  recommendPlacement,
} from '../src/placement-rubric';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const compile = (track: string) =>
  compileRelease(root, join(root, 'releases', track, 's04-transit-v1'));

it.each([
  [4, 11, 'independent', 'lower'],
  [5, 8, 'independent', 'lower'],
  [5, 9, 'independent', 'higher'],
  [5, 9, 'unknown', 'lower'],
  [5, 10, 'unknown', 'higher'],
  [6, 11, 'unknown', 'higher'],
])(
  'scores %i/6 and %i/11 with practical evidence %s as %s',
  (first, second, practical, expected) => {
    const answers = {
      estimate: 'unknown',
      'station-sign': practical,
      'family-directions': 'unknown',
      'edge-arrival-question': Array.from(
        { length: 6 - first },
        (_, index) => index,
      ),
      'edge-directions-question': Array.from(
        { length: 11 - second },
        (_, index) => index,
      ),
    };
    expect(recommendPlacement(answers)).toBe(expected);
    expect(recommendPlacement({ ...answers, estimate: 'legacy-six' })).toBe(
      expected,
    );
  },
);

it.each(['mandarin-simplified', 'mandarin-traditional'])(
  'loads only the reviewed placement tasks for %s',
  async (track) => {
    const { snapshot } = await compile(track);
    const content = readPlacementContent(snapshot)!;
    expect(content.questions.map(({ step }) => step)).toEqual([
      'self-estimate',
      'practical',
      'practical',
      'edge',
      'edge',
    ]);
    const [first, second] = content.questions.filter(
      (question) => question.step === 'edge',
    );
    expect(first?.positions).toEqual([0, 1, 2, 4, 5, 6]);
    expect(second?.positions).toHaveLength(11);
    expect(acceptsAnswer(first!, [0, 6])).toBe(true);
    expect(acceptsAnswer(first!, [])).toBe(true);
    expect(acceptsAnswer(first!, [3])).toBe(false);
    expect(acceptsAnswer(first!, [0, 0])).toBe(false);
    expect(recommendPlacement({ estimate: 'unknown' })).toBeNull();
    expect(
      readPlacementContent({
        ...snapshot,
        placement: snapshot.placement.slice(1),
      }),
    ).toBeNull();
  },
);

describe.runIf(Boolean(testDatabaseUrl))(
  'P1-B placement through the restricted API',
  () => {
    let db: Awaited<ReturnType<typeof disposableDatabase>>;
    let runtime: Pool;
    let app: ReturnType<typeof createApp>;
    const subject = 'user_placement_test';
    const bindings = {
      APP_ENV: 'local',
      CLERK_AUTHORIZED_PARTIES: 'http://localhost:5173',
      CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
      CLERK_SECRET_KEY: 'sk_test_fixture',
      DATABASE_URL: 'postgresql://fixture.invalid/unwash',
    };
    const call = (procedure: string, input?: object, identity = subject) =>
      app.request(
        '/api/trpc/onboarding.' + procedure,
        {
          headers: {
            ...(identity ? { authorization: identity } : {}),
            ...(input ? { 'content-type': 'application/json' } : {}),
          },
          ...(input ? { method: 'POST', body: JSON.stringify(input) } : {}),
        },
        bindings,
      );

    async function result<T>(response: Response): Promise<T> {
      expect(response.status).toBe(200);
      return ((await response.json()) as { result: { data: T } }).result.data;
    }

    beforeAll(async () => {
      db = await disposableDatabase();
      await runMigrations(db.connection, await loadMigrations());
      await seedFoundation(db.pool);
      const release = await compile('mandarin-simplified');
      const snapshot = release.snapshot;
      await db.pool.query(
        'update unwash.levels set code = case ordinal when 1 then $1 else $2 end where track_id = $3',
        ['hsk-1', 'hsk-2', fixture.simplified],
      );
      await db.pool.query(
        `insert into unwash.levels (track_id, ordinal, code, label)
          values ($1, 3, 'hsk-3', 'HSK 3') on conflict do nothing`,
        [fixture.simplified],
      );
      await db.pool.query(
        `insert into unwash.curriculum_releases (id, track_id, version, snapshot, content_hash, publication_evidence)
      values ($1, $2, $3, $4, $5, jsonb_build_object('candidateHash', $5::text, 'reportHash', repeat('c', 64), 'reviewer', 'test'))`,
        [
          snapshot.release.releaseId,
          fixture.simplified,
          snapshot.release.version,
          snapshot,
          release.hash,
        ],
      );
      await db.pool.query(
        'insert into unwash.active_curriculum_releases values ($1, $2)',
        [fixture.simplified, snapshot.release.releaseId],
      );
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

    type State = Awaited<ReturnType<typeof getDiagnosis>>;
    type Account = Awaited<ReturnType<typeof getOnboardingState>>;
    const revision = ({ releaseId, revision, preferenceRevision }: State) => ({
      releaseId,
      revision,
      preferenceRevision,
    });

    it('pins content, resumes exact responses, serializes stale writes and confirms without starting learning', async () => {
      expect((await call('getDiagnosis', undefined, '')).status).toBe(401);
      expect((await call('confirmPlacement', {}, '')).status).toBe(401);
      expect((await call('getDiagnosis')).status).toBe(409);
      const track = await result<Account>(
        await call('savePreferences', {
          step: 'track',
          track: 'mandarin-simplified',
          revision: null,
          operationId: v7(),
        }),
      );
      await result<Account>(
        await call('savePreferences', {
          step: 'pronunciation',
          pronunciation: 'pinyin',
          revision: track.revision,
          operationId: v7(),
        }),
      );

      let state = await result<State>(await call('getDiagnosis'));
      expect(state.answers).toEqual({});
      const command = (questionId: string, answer: string | number[]) => ({
        ...revision(state),
        questionId,
        answer,
        operationId: v7(),
      });
      expect(
        (
          await call(
            'saveDiagnosisAnswer',
            command('station-sign', 'independent'),
          )
        ).status,
      ).toBe(400);
      const first = command('estimate', 'unknown');
      const duplicate = await Promise.all([
        call('saveDiagnosisAnswer', first),
        call('saveDiagnosisAnswer', first),
      ]);
      expect(duplicate.map(({ status }) => status)).toEqual([200, 200]);
      state = await result<State>(await call('getDiagnosis'));
      expect(state.answers).toEqual({ estimate: 'unknown' });
      expect(
        (
          await call('confirmPlacement', {
            ...revision(state),
            operationId: v7(),
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await call(
            'saveDiagnosisAnswer',
            { ...first, operationId: v7() },
            'user_wrong_learner',
          )
        ).status,
      ).toBe(409);

      await db.pool.query(
        'update unwash.active_curriculum_releases set release_id = $1 where track_id = $2',
        [fixture.simplifiedRelease, fixture.simplified],
      );
      expect((await result<State>(await call('getDiagnosis'))).releaseId).toBe(
        state.releaseId,
      );
      expect(
        (await call('getDiagnosis', undefined, 'user_fixture_one')).status,
      ).toBe(404);
      const next = command('station-sign', 'independent');
      const contenders = await Promise.all([
        call('saveDiagnosisAnswer', next),
        call('saveDiagnosisAnswer', { ...next, operationId: v7() }),
      ]);
      expect(contenders.map(({ status }) => status).sort()).toEqual([200, 409]);
      state = await result<State>(await call('getDiagnosis'));

      state = await result<State>(
        await call(
          'saveDiagnosisAnswer',
          command('family-directions', 'unknown'),
        ),
      );
      expect(
        (
          await call(
            'saveDiagnosisAnswer',
            command('edge-arrival-question', [3]),
          )
        ).status,
      ).toBe(400);
      state = await result<State>(
        await call('saveDiagnosisAnswer', command('edge-arrival-question', [])),
      );
      state = await result<State>(
        await call(
          'saveDiagnosisAnswer',
          command('edge-directions-question', [0, 1]),
        ),
      );
      expect(state.recommendation).toMatchObject({
        ordinal: 2,
        confirmed: false,
      });
      expect((await result<Account>(await call('getState'))).nextStep).toBe(
        'diagnosis',
      );
      expect((await call('getPlan')).status).toBe(409);

      const confirmation = { ...revision(state), operationId: v7() };
      await db.pool
        .query(`create function unwash.fail_placement_confirmation() returns trigger language plpgsql as $$
        begin raise exception 'injected confirmation failure'; end; $$;
        create trigger fail_placement_confirmation before update on unwash.diagnosis_sessions
        for each row when (new.confirmed_at is not null) execute function unwash.fail_placement_confirmation()`);
      try {
        expect((await call('confirmPlacement', confirmation)).status).toBe(500);
        expect((await result<Account>(await call('getState'))).nextStep).toBe(
          'diagnosis',
        );
        expect(
          (await result<State>(await call('getDiagnosis'))).recommendation,
        ).toMatchObject({ ordinal: 2, confirmed: false });
      } finally {
        await db.pool.query(
          'drop trigger fail_placement_confirmation on unwash.diagnosis_sessions',
        );
      }
      const confirmed = await Promise.all([
        call('confirmPlacement', confirmation),
        call('confirmPlacement', confirmation),
      ]);
      expect(confirmed.map(({ status }) => status)).toEqual([200, 200]);
      expect((await result<Account>(await call('getState'))).nextStep).toBe(
        'plan',
      );
      const profile = await db.pool.query(
        `select start_level_ordinal, learning_started_at, placement_locked_at
      from unwash.learning_profiles join unwash.users on unwash.users.id = user_id where clerk_user_id = $1`,
        [subject],
      );
      expect(profile.rows).toEqual([
        {
          start_level_ordinal: 2,
          learning_started_at: null,
          placement_locked_at: null,
        },
      ]);

      state = await result<State>(await call('getDiagnosis'));
      const savedPlan = await call('savePlan', {
        placementRevision: state.revision,
        revision: null,
        target: 3,
        pace: 6,
        operationId: v7(),
      });
      expect(savedPlan.status).toBe(200);
      const {
        result: { data: planDraft },
      } = (await savedPlan.json()) as {
        result: { data: { revision: string } };
      };
      expect(
        (
          await call('rankMilestones', {
            placementRevision: state.revision,
            revision: planDraft.revision,
            ranking: [],
            operationId: v7(),
          })
        ).status,
      ).toBe(200);
      state = await result<State>(
        await call(
          'saveDiagnosisAnswer',
          command('edge-arrival-question', [0, 1]),
        ),
      );
      expect(state.recommendation).toMatchObject({
        ordinal: 1,
        confirmed: false,
      });
      expect((await result<Account>(await call('getState'))).nextStep).toBe(
        'diagnosis',
      );
      state = await result<State>(
        await call('confirmPlacement', {
          ...revision(state),
          operationId: v7(),
        }),
      );
      expect(state.recommendation).toMatchObject({
        ordinal: 1,
        confirmed: true,
      });
      expect(await (await call('getPlan')).json()).toMatchObject({
        result: { data: { revision: null, target: null, ranking: null } },
      });

      const {
        rows: [window],
      } = await db.pool.query<{ used: number }>(
        `select count(*)::int as used
        from unwash.operation_idempotency join unwash.users on unwash.users.id = user_id
        where clerk_user_id = $1 and operation_name in ('onboarding.save_diagnosis_answer.v1', 'onboarding.confirm_placement.v1')`,
        [subject],
      );
      for (let writes = window!.used; writes < 30; writes += 1) {
        state = await result<State>(
          await call('saveDiagnosisAnswer', command('estimate', 'unknown')),
        );
      }
      expect(
        (await call('saveDiagnosisAnswer', command('estimate', 'unknown')))
          .status,
      ).toBe(429);

      await db.pool.query(
        `update unwash.learning_profiles set target_level_ordinal = 2, daily_bundle_size = 5,
      placement_locked_at = now(), learning_started_at = now() where user_id = (select id from unwash.users where clerk_user_id = $1)`,
        [subject],
      );
      expect((await call('getDiagnosis')).status).toBe(409);
      expect(
        (
          await call(
            'saveDiagnosisAnswer',
            command('edge-arrival-question', []),
          )
        ).status,
      ).toBe(409);
    });
  },
);
