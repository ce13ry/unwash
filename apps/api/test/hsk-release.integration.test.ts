import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  compileRelease,
  releaseDiff,
  type CompiledRelease,
} from '../scripts/curriculum/compile';
import { hskReleaseVersion } from '../scripts/curriculum/hsk-release';
import { publishRelease } from '../scripts/curriculum/publication';
import {
  approvedReleases,
  approvedTraditionalReleases,
  firstRelease,
} from '../scripts/curriculum/published';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import type { listFinishedMilestones } from '../src/claim-milestone';
import type { getLessonSession } from '../src/lesson-session';
import type { getOnboardingState } from '../src/onboarding';
import type { getDiagnosis } from '../src/placement';
import { disposableDatabase, testDatabaseUrl } from './database-fixtures';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const releases: CompiledRelease[] = [];

beforeAll(async () => {
  for (const version of [
    firstRelease,
    ...approvedReleases.map(({ version }) => version),
  ])
    releases.push(
      await compileRelease(
        root,
        join(root, 'releases', 'mandarin-simplified', version),
      ),
    );
}, 60_000);

it('matches every approval to its stored release', () => {
  for (const [index, { approval }] of approvedReleases.entries()) {
    const report = releaseDiff(releases[index + 1]!, releases[index]);
    expect(report.pending).toEqual([]);
    expect(report).toMatchObject({
      candidateHash: approval.candidateHash,
      reportHash: approval.reportHash,
      parentHash: approval.parentHash,
    });
  }
});

it('explains every silent reading and says who checked each recording', () => {
  const { snapshot } = releases.at(-1)!;
  expect(snapshot.release).toMatchObject({
    version: hskReleaseVersion,
    intent: 'curriculum',
  });
  expect(snapshot.characters).toHaveLength(1940);
  for (const { audioId, silentReason } of snapshot.readings)
    expect(Boolean(audioId)).toBe(!silentReason);
  const unheard = snapshot.audio.filter(
    ({ review }) =>
      review.status === 'approved' &&
      review.reviewer === 'ai-agent-file-check-not-listened',
  );
  expect(unheard.length).toBeGreaterThan(800);
});

it('ends every goal with a passage made of the characters it teaches', () => {
  const { milestones, sentences } = releases.at(-1)!.snapshot;
  expect(milestones).toHaveLength(13);
  for (const { id, characterIds, challenge } of milestones) {
    const passage = sentences.find((row) => row.id === challenge?.sentenceId);
    expect(passage?.spans.length, id).toBeGreaterThan(5);
    expect(characterIds, id).toEqual(
      expect.arrayContaining(
        passage!.spans.map(({ characterId }) => characterId),
      ),
    );
  }
});

describe.runIf(Boolean(testDatabaseUrl))('the hosted HSK 1–6 release', () => {
  let db: Awaited<ReturnType<typeof disposableDatabase>>;
  let runtime: Pool;
  let app: ReturnType<typeof createApp>;
  let learner = 'hosted_learner';
  const call = async <T>(procedure: string, input?: object): Promise<T> => {
    const response = await app.request(
      '/api/trpc/' + procedure,
      {
        headers: {
          authorization: learner,
          ...(input && { 'content-type': 'application/json' }),
        },
        ...(input && { method: 'POST', body: JSON.stringify(input) }),
      },
      {
        APP_ENV: 'production',
        CLERK_AUTHORIZED_PARTIES: 'https://unwash.example',
        CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
        CLERK_SECRET_KEY: 'sk_test_fixture',
        DATABASE_URL: 'postgresql://fixture.invalid/unwash',
      },
    );
    expect(response.status, procedure).toBe(200);
    return ((await response.json()) as { result: { data: T } }).result.data;
  };

  beforeAll(async () => {
    db = await disposableDatabase();
    await runMigrations(db.connection, await loadMigrations());
    const media = join(root, 'media');
    const report = releaseDiff(releases[0]!);
    await publishRelease(
      db.pool,
      releases[0]!,
      {
        ...approvedReleases[0].approval,
        candidateHash: report.candidateHash,
        reportHash: report.reportHash,
        parentHash: null,
        expectedActiveReleaseId: null,
      },
      media,
    );
    for (const [index, { approval }] of approvedReleases.entries())
      await publishRelease(
        db.pool,
        releases[index + 1]!,
        approval,
        media,
        releases[index],
      );
    runtime = new Pool({ ...db.connection, options: '-c role=unwash_api' });
    const database = drizzle(runtime);
    app = createApp({
      database: () => database,
      clock: () => new Date('2030-01-07T12:00:00Z'),
      verifyAuth: async (request) => {
        const subject = request.headers.get('authorization');
        return subject ? { subject } : null;
      },
    });
  }, 60_000);

  afterAll(async () => {
    await runtime?.end();
    await db?.close();
  });

  type Session = Awaited<ReturnType<typeof getLessonSession>>;
  type Account = Awaited<ReturnType<typeof getOnboardingState>>;

  /** Signs up at HSK 6 and opens the first lesson. */
  async function startLearning(
    trackCode: 'mandarin-simplified' | 'mandarin-traditional',
    pronunciation: 'pinyin' | 'zhuyin',
  ) {
    type State = Awaited<ReturnType<typeof getDiagnosis>>;
    type Plan = { revision: string; eligible: { id: string }[] };
    const track = await call<Account>('onboarding.savePreferences', {
      step: 'track',
      track: trackCode,
      revision: null,
      operationId: v7(),
    });
    await call('onboarding.savePreferences', {
      step: 'pronunciation',
      pronunciation,
      revision: track.revision,
      operationId: v7(),
    });

    let state = await call<State>('onboarding.getDiagnosis');
    const command = () => ({
      releaseId: state.releaseId,
      revision: state.revision,
      preferenceRevision: state.preferenceRevision,
      operationId: v7(),
    });
    for (let step = 0; !state.recommendation && step < 31; step += 1) {
      const question = state.questions.find(
        ({ id }) => !Object.hasOwn(state.answers, id),
      )!;
      state = await call<State>('onboarding.saveDiagnosisAnswer', {
        ...command(),
        questionId: question.id,
        answer:
          question.step === 'level-choice'
            ? 'hsk-6'
            : question.step === 'edge'
              ? []
              : 'independent',
      });
    }
    expect(state.recommendation?.label).toBe('HSK 6');
    state = await call<State>('onboarding.confirmPlacement', command());
    expect(state.recommendation?.confirmed).toBe(true);
    const plan = await call<Plan>('onboarding.savePlan', {
      placementRevision: state.revision,
      revision: null,
      target: 6,
      pace: 5,
      operationId: v7(),
    });
    const ranked = await call<{ revision: string }>(
      'onboarding.rankMilestones',
      {
        placementRevision: state.revision,
        revision: plan.revision,
        ranking: plan.eligible.map(({ id }) => id),
        operationId: v7(),
      },
    );
    await call('onboarding.confirmOnboarding', {
      placementRevision: state.revision,
      preferenceRevision: state.preferenceRevision,
      revision: ranked.revision,
      operationId: v7(),
    });
    await call('home.setInitialTimezone', {
      timezone: 'UTC',
      operationId: v7(),
    });

    const { lesson } = await call<Session>('lesson.getToday', {
      operationId: v7(),
    });
    let session: Session;
    const next = (action: string, extra = {}) =>
      call('lesson.moveCheckpoint', {
        lessonId: lesson.id,
        revision: session.lesson.revision,
        action,
        operationId: v7(),
        ...extra,
      });
    const open = async () =>
      (session = await call<Session>(
        'lesson.getSession?input=' +
          encodeURIComponent(JSON.stringify({ lessonId: lesson.id })),
      ));
    await open();
    await next('complete_warmup');
    await open();
    return {
      lesson,
      session: () => session,
      next,
      open,
    };
  }

  it('places a production learner at HSK 6 and teaches the first lesson', async () => {
    expect(
      (await call<Account>('onboarding.getState')).availableTracks,
    ).toEqual(['mandarin-simplified']);
    const { lesson, session, next, open } = await startLearning(
      'mandarin-simplified',
      'pinyin',
    );
    expect(session().teaching).toHaveLength(5);
    // Published lessons play approved clips only, so none may be missing here.
    for (const card of session().teaching) {
      expect(card.audioKey, card.glyph).toMatch(/^pronunciation\/sha256\//u);
      expect(card.compounds?.length, card.glyph).toBeGreaterThan(0);
    }
    await next('complete_learn');
    await open();
    await next('complete_review');
    await open();
    expect(session().reading.length).toBeGreaterThan(0);

    // A finished goal can be reopened once its first showing is over.
    const finished = () =>
      call<Awaited<ReturnType<typeof listFinishedMilestones>>>(
        'library.listFinishedMilestones',
      );
    const goal = releases
      .at(-1)!
      .snapshot.milestones.find(({ id }) => id === 'read-contract-terms')!;
    await db.pool.query(
      `insert into unwash.user_milestone_completions (user_id, milestone_id, lesson_id, rank)
       select user_id, $1, id, 1 from unwash.lesson_instances where id = $2`,
      [goal.id, lesson.id],
    );
    expect(await finished()).toEqual({ milestones: [] });
    expect(await call('home.getDashboard')).toMatchObject({
      hasFinishedMilestones: false,
      progress: { levels: [{ label: 'HSK 6', learned: 0, target: 413 }] },
    });
    await db.pool.query(
      'update unwash.user_milestone_completions set presented_at = now()',
    );
    expect(await finished()).toEqual({
      milestones: [
        {
          id: goal.id,
          goal: goal.goal,
          action: goal.action,
          challenge: {
            text: expect.stringMatching(/^乙方应于每月五日前偿还贷款。/u),
            language: 'zh-Hans',
            prompt: goal.challenge!.prompt,
            answer: goal.challenge!.answer,
            sample: false,
          },
        },
      ],
    });
    expect(await call('home.getDashboard')).toMatchObject({
      hasFinishedMilestones: true,
    });
  });

  it('offers Traditional once it is live and teaches the first lesson', async () => {
    const { version, approval } = approvedTraditionalReleases[0];
    const release = await compileRelease(
      root,
      join(root, 'releases', 'mandarin-traditional', version),
    );
    await publishRelease(db.pool, release, approval, join(root, 'media'));
    learner = 'traditional_learner';
    expect(
      (await call<Account>('onboarding.getState')).availableTracks,
    ).toEqual(['mandarin-simplified', 'mandarin-traditional']);

    const { session, next, open } = await startLearning(
      'mandarin-traditional',
      'zhuyin',
    );
    expect(session()).toMatchObject({
      track: 'mandarin-traditional',
      pronunciation: 'zhuyin',
    });
    expect(session().teaching).toHaveLength(5);
    const glyphs = new Set(
      release.snapshot.characters.map(({ glyph }) => glyph),
    );
    for (const card of session().teaching) {
      expect(glyphs, card.glyph).toContain(card.glyph);
      expect(card.compounds.length, card.glyph).toBeGreaterThan(0);
    }
    await next('complete_learn');
    await open();
    await next('complete_review');
    await open();
    expect(session().reading.length).toBeGreaterThan(0);
    for (const { text, spans } of session().reading)
      for (const { start } of spans) expect(glyphs).toContain([...text][start]);
  });

  it('fetches each release once and leaves sentences until they are needed', async () => {
    const queries: string[] = [];
    const { rows } = await db.pool.query<{ id: string }>(
      `select release_id as id from unwash.active_curriculum_releases as active
       join unwash.tracks as track on track.id = active.track_id
       where track.code = 'mandarin-traditional'`,
    );
    const database = drizzle(runtime, {
      logger: { logQuery: (query) => queries.push(query) },
    });
    vi.resetModules();
    const content = await import('../src/release-snapshot');
    const first = await content.loadSnapshot(database, rows[0]!.id);
    expect(first).not.toHaveProperty('sentences');
    expect(first).toHaveProperty('characters');
    expect(await content.loadSnapshot(database, rows[0]!.id)).toBe(first);
    expect(queries).toHaveLength(1);
    expect(await content.loadSentences(database, rows[0]!.id)).toHaveLength(
      6798,
    );
    expect(queries).toHaveLength(2);
  });
});
