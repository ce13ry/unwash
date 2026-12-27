import { serve } from '@hono/node-server';
import { drizzle } from 'drizzle-orm/node-postgres';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import {
  compileRelease,
  releaseDiff,
  verifyLocalMedia,
} from '../scripts/curriculum/compile';
import {
  compileHskPreview,
  hskPreviewSources,
} from '../scripts/curriculum/hsk-preview';
import { hskReleaseVersion } from '../scripts/curriculum/hsk-release';
import { publishRelease } from '../scripts/curriculum/publication';
import { approvedReleases } from '../scripts/curriculum/published';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import { getToday } from '../src/daily-assignment';
import { completeReview, openReview } from '../src/weekly';
import { listeningReview } from './listening-review';
import { disposableDatabase, testDatabaseUrl } from './database-fixtures';

if (!testDatabaseUrl)
  throw new Error('Set TEST_DATABASE_URL to disposable PostgreSQL 17.');
const db = await disposableDatabase();
const runtime = new Pool({ ...db.connection, options: '-c role=unwash_api' });
const database = drizzle(runtime);
const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const subjects = new Set<string>();
const manualOrigin = process.env.UNWASH_MANUAL_FIXTURE_ORIGIN;
const readingGoalsPreview =
  Boolean(manualOrigin) && process.env.UNWASH_READING_GOALS_PREVIEW === '1';
// The stored HSK 1–6 release, unless source paths ask for a fresh build.
const storedHsk =
  readingGoalsPreview &&
  process.env.UNWASH_HSK_RELEASE === '1' &&
  !hskPreviewSources(process.env);
const readingGoalsDays = new Map<string, number>();
const manualScenarios = [
  'onboarding',
  ...(readingGoalsPreview ? ['reading-goals', 'family-meals'] : []),
  'flashcards',
  'sunday',
  'report',
] as const;
let simplifiedFixture: {
  trackId: string;
  snapshot: Awaited<ReturnType<typeof compileRelease>>['snapshot'];
};
let readingGoalsParent: Awaited<ReturnType<typeof compileRelease>>;
// The Sunday learners always see the most recent Sunday, whatever today is.
const sundaySubjects = new Set(['sunday', 'sunday-empty', 'history']);
const sunday = new Date();
sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay());
sunday.setUTCHours(12, 0, 0, 0);
const beforeSunday = (days: number) =>
  new Date(sunday.getTime() - days * 86_400_000).toISOString();

async function seedAccount(
  subject: string,
  trackId: string,
  pronunciation = 'pinyin',
  pace = 5,
) {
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
    [learner, trackId, pronunciation, pace],
  );
  return learner;
}

async function seedSavedReport(learner: string) {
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

async function launchScenario(request: Request) {
  if (
    request.method !== 'POST' ||
    request.headers.get('origin') !== manualOrigin
  )
    return Response.json(
      { error: 'Open the local scenario menu to start.' },
      { status: 403 },
    );
  const scenario = new URL(request.url).searchParams.get('scenario');
  if (!manualScenarios.some((name) => name === scenario))
    return Response.json({ error: 'Unknown scenario.' }, { status: 400 });

  const subject = 'manual-' + v7();
  if (scenario === 'onboarding' || scenario === 'reading-goals') {
    subjects.add(subject);
    if (scenario === 'reading-goals') readingGoalsDays.set(subject, 0);
    return Response.json({ subject, destination: '/onboarding/track' });
  }
  if (scenario === 'family-meals') {
    const { trackId } = simplifiedFixture;
    const learner = await seedAccount(subject, trackId);
    const known = readingGoalsParent.snapshot.characters
      .filter(({ level }) => level === 'hsk-1' || level === 'hsk-2')
      .map(({ id }) => id);
    await db.pool.query(
      `insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
       select $1, $2, id, 'learned', 0 from unnest($3::text[]) as id`,
      [learner, trackId, known],
    );
    subjects.add(subject);
    readingGoalsDays.set(subject, 0);
    return Response.json({ subject, destination: '/home' });
  }
  const { trackId, snapshot } = simplifiedFixture;
  const learner = await seedAccount(subject, trackId);
  await seedWeek(learner, trackId, snapshot);
  if (scenario === 'report') await seedSavedReport(learner);
  subjects.add(subject);
  sundaySubjects.add(subject);
  return Response.json({
    subject,
    destination:
      scenario === 'flashcards'
        ? '/home?scenarioView=week'
        : '/home?scenarioView=sunday',
  });
}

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
    if (!traditional)
      simplifiedFixture = { trackId: trackRow!.id, snapshot: release.snapshot };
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
      const learner = await seedAccount(
        subject,
        trackRow!.id,
        traditional ? 'zhuyin' : 'pinyin',
        subject === 'review-ten' ? 10 : 5,
      );
      if (sundaySubjects.has(subject)) {
        if (subject !== 'sunday-empty')
          await seedWeek(learner, trackRow!.id, release.snapshot);
        if (subject === 'history') await seedSavedReport(learner);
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
  if (readingGoalsPreview) await seedReadingGoals();
}

async function seedReadingGoals() {
  const track = 'mandarin-simplified';
  const media = join(root, 'media');
  const parent = await compileRelease(
    root,
    join(root, 'releases', track, 'transit-v2'),
  );
  readingGoalsParent = parent;
  await publishRelease(
    db.pool,
    parent,
    approvedReleases[0].approval,
    media,
    await compileRelease(root, join(root, 'releases', track, 's04-transit-v1')),
  );
  if (storedHsk) {
    let release = parent;
    for (const { version, approval } of approvedReleases.slice(1)) {
      const next = await compileRelease(
        root,
        join(root, 'releases', track, version),
      );
      await publishRelease(db.pool, next, approval, media, release);
      release = next;
    }
    console.log(
      `Published ${hskReleaseVersion} locally with ${release.snapshot.characters.length} characters.`,
    );
    return;
  }
  const preview = await compileRelease(
    root,
    join(root, 'releases', track, 'reading-goals-preview-v1'),
  );
  await verifyLocalMedia(preview, media);
  await seedPreviewSnapshot(preview, parent);
  const inputPaths = hskPreviewSources(process.env);
  if (inputPaths) {
    const expanded = await compileHskPreview(root, inputPaths);
    // Its other clips were hashed from the local files just now.
    await seedPreviewSnapshot(expanded, preview);
    console.log(
      `Loaded HSK 1–6 preview with ${expanded.snapshot.characters.length} characters.`,
    );
  }
}

async function seedPreviewSnapshot(
  preview: Awaited<ReturnType<typeof compileRelease>>,
  parent: Awaited<ReturnType<typeof compileRelease>>,
) {
  if (preview.snapshot.release.intent !== 'preview')
    throw new Error(
      'Expected a preview release for the reading goals scenario.',
    );
  const report = releaseDiff(preview, parent);
  const { releaseId, version } = preview.snapshot.release;
  for (const { ordinal, code, label } of preview.snapshot.levels) {
    await db.pool.query(
      `insert into unwash.levels (track_id, ordinal, code, label) values ($1, $2, $3, $4)
       on conflict (track_id, ordinal) do nothing`,
      [simplifiedFixture.trackId, ordinal, code, label],
    );
  }
  // This database is disposable. Sample content has no publication approval.
  await db.pool.query(
    `with release as (
       insert into unwash.curriculum_releases
         (id, track_id, version, snapshot, content_hash, publication_evidence)
       values ($1, $2, $3, $4, $5, $6) returning id
     )
     update unwash.active_curriculum_releases set release_id = release.id
     from release where track_id = $2`,
    [
      releaseId,
      simplifiedFixture.trackId,
      version,
      preview.snapshot,
      preview.hash,
      {
        candidateHash: preview.hash,
        reportHash: report.reportHash,
        reviewer: 'local-fixture',
      },
    ],
  );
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
const deletionRetries = new Set<string>();
const dependencies = {
  database: () => database,
  verifyAuth: async (request: Request) => {
    const subject = subjectOf(request);
    return subject && subjects.has(subject) ? { subject } : null;
  },
  deleteIdentity: async (subject: string) => {
    if (
      !manualOrigin ||
      !subject.startsWith('manual-') ||
      !subjects.has(subject)
    )
      throw new Error('Account deletion requires an isolated manual fixture.');
    if (!deletionRetries.has(subject)) {
      deletionRetries.add(subject);
      throw new Error('Fixture identity service temporarily unavailable.');
    }
  },
};
const app = createApp(dependencies);
const sundayApp = createApp({ ...dependencies, clock: () => sunday });
const storyDays = new Map(
  (
    [
      ['lesson', '2030-01-07T12:00:00Z'],
      ['practice', '2030-01-09T12:00:00Z'],
      ['review', '2030-01-13T12:00:00Z'],
      ['history', '2030-01-14T12:00:00Z'],
    ] as const
  ).map(([day, instant]): [string, ReturnType<typeof createApp>] => [
    day,
    createApp({ ...dependencies, clock: () => new Date(instant) }),
  ]),
);
const readingGoalsWeek = Array.from({ length: 8 }, (_, day) =>
  createApp({
    ...dependencies,
    clock: () => new Date(Date.UTC(2030, 0, 7 + day, 12)),
  }),
);
const listeningSources = readingGoalsPreview
  ? hskPreviewSources(process.env)
  : undefined;
const listening = listeningSources?.audio
  ? listeningReview(listeningSources, () =>
      compileHskPreview(root, listeningSources),
    )
  : undefined;
const server = serve(
  {
    hostname: '127.0.0.1',
    port: Number(process.env.P3_BROWSER_API_PORT ?? '8787'),
    fetch: async (request) => {
      if (
        manualOrigin &&
        new URL(request.url).pathname === '/api/__fixtures/scenario'
      ) {
        try {
          return await launchScenario(request);
        } catch (error) {
          console.error('Unable to seed the local scenario.', error);
          return Response.json(
            { error: 'The local test account could not be created.' },
            { status: 500 },
          );
        }
      }
      if (
        listening &&
        new URL(request.url).pathname === '/api/__fixtures/listening'
      )
        return listening(request, manualOrigin!);
      const subject = subjectOf(request) ?? '';
      const readingGoalsDay = readingGoalsDays.get(subject);
      if (
        readingGoalsPreview &&
        new URL(request.url).pathname === '/api/__fixtures/advance'
      ) {
        if (
          request.method !== 'POST' ||
          request.headers.get('origin') !== manualOrigin ||
          readingGoalsDay === undefined
        )
          return Response.json(
            { error: 'Open the reading goals scenario first.' },
            { status: 403 },
          );
        if (readingGoalsDay + 1 >= readingGoalsWeek.length)
          return Response.json(
            { error: 'End of the preview week.' },
            { status: 409 },
          );
        readingGoalsDays.set(subject, readingGoalsDay + 1);
        return Response.json({ day: readingGoalsDay + 1 });
      }
      const storyApp =
        manualOrigin && subject.startsWith('manual-')
          ? storyDays.get(request.headers.get('x-unwash-story-day') ?? '')
          : undefined;
      const selected =
        readingGoalsDay === undefined
          ? (storyApp ?? (sundaySubjects.has(subject) ? sundayApp : app))
          : readingGoalsWeek[readingGoalsDay]!;
      return selected.fetch(request, {
        APP_ENV: 'local',
        CLERK_AUTHORIZED_PARTIES: manualOrigin ?? 'http://127.0.0.1:5182',
        CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
        CLERK_SECRET_KEY: 'sk_test_fixture',
        DATABASE_URL: 'postgresql://fixture.invalid/unwash',
      });
    },
  },
  ({ port }) => process.send?.({ ready: true, port }),
);
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  try {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await runtime.end();
    await db.close();
  } finally {
    if (process.connected) process.disconnect?.();
  }
}
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
if (process.connected)
  process.on('message', (message) => {
    if (message === 'stop') void stop();
  });
