import { createHmac } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import { deleteClerkIdentity } from '../src/auth';
import {
  validateServerEnvironment,
  type ServerBindings,
} from '../src/environment';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

const signingKey = Buffer.alloc(32, 7);
const bindings: ServerBindings = {
  APP_ENV: 'local',
  CLERK_AUTHORIZED_PARTIES: 'http://localhost:5173',
  CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
  CLERK_SECRET_KEY: 'sk_test_fixture',
  CLERK_WEBHOOK_SIGNING_SECRET: 'whsec_' + signingKey.toString('base64'),
  DATABASE_URL: 'postgresql://fixture.invalid/unwash',
};

function delivery(type: string, subject: string, tampered = false) {
  const body = JSON.stringify({ type, data: { id: subject } });
  const id = 'msg_' + v7();
  const time = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', signingKey)
    .update(`${id}.${time}.${body}`)
    .digest('base64');
  return {
    method: 'POST',
    body: tampered ? body + ' ' : body,
    headers: {
      'svix-id': id,
      'svix-timestamp': time,
      'svix-signature': 'v1,' + signature,
    },
  };
}

it('requires Clerk to confirm the exact identity or report it already absent', async () => {
  const subject = 'user_erase_fixture';
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ object: 'user', id: subject, deleted: true }),
    )
    .mockResolvedValueOnce(
      Response.json({ object: 'user', id: 'user_other', deleted: true }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { errors: [{ code: 'resource_not_found' }] },
        { status: 404 },
      ),
    );
  vi.stubGlobal('fetch', fetch);
  try {
    const environment = validateServerEnvironment(bindings);
    await expect(
      deleteClerkIdentity(subject, environment),
    ).resolves.toBeUndefined();
    await expect(deleteClerkIdentity(subject, environment)).rejects.toThrow(
      'Clerk did not confirm account deletion',
    );
    await expect(
      deleteClerkIdentity(subject, environment),
    ).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('rejects signed-out onboarding and unsigned or tampered webhooks before opening a database', async () => {
  const database = vi.fn(() => {
    throw new Error('Unexpected database call');
  });
  const app = createApp({ database, verifyAuth: async () => null });
  const signedOut = await app.request(
    '/api/trpc/onboarding.getState',
    {},
    bindings,
  );
  expect(signedOut.status).toBe(401);
  expect(signedOut.headers.get('cache-control')).toBe('no-store');
  expect(
    (
      await app.request(
        '/api/trpc/onboarding.savePreferences',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        },
        bindings,
      )
    ).status,
  ).toBe(401);
  expect(
    (await app.request('/api/webhooks/clerk', { method: 'POST' }, bindings))
      .status,
  ).toBe(400);
  expect(
    (
      await app.request(
        '/api/webhooks/clerk',
        delivery('user.created', 'user_a', true),
        bindings,
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await app.request(
        '/api/webhooks/clerk',
        delivery('session.created', 'session_a'),
        bindings,
      )
    ).status,
  ).toBe(204);
  expect(database).not.toHaveBeenCalled();
});

describe.runIf(Boolean(testDatabaseUrl))(
  'P1-A account API with the restricted PostgreSQL role',
  () => {
    let db: Awaited<ReturnType<typeof disposableDatabase>>;
    let runtime: Pool;
    let app: ReturnType<typeof createApp>;
    const deleteIdentity = vi.fn<(subject: string) => Promise<void>>(
      async () => {},
    );

    beforeAll(async () => {
      db = await disposableDatabase();
      await runMigrations(db.connection, await loadMigrations());
      await seedFoundation(db.pool);
      await db.pool.query(
        'insert into unwash.active_curriculum_releases values ($1, $2), ($3, $4)',
        [
          fixture.simplified,
          fixture.simplifiedRelease,
          fixture.traditional,
          fixture.traditionalRelease,
        ],
      );
      runtime = new Pool({ ...db.connection, options: '-c role=unwash_api' });
      const database = drizzle(runtime);
      app = createApp({
        database: () => database,
        deleteIdentity,
        verifyAuth: async (request) => {
          const subject = request.headers
            .get('authorization')
            ?.replace(/^Bearer /u, '');
          return subject ? { subject } : null;
        },
      });
    });

    afterAll(async () => {
      await runtime?.end();
      await db?.close();
    });

    const webhook = (request: RequestInit) =>
      app.request('/api/webhooks/clerk', request, bindings);
    const state = (subject: string, environment: ServerBindings = bindings) =>
      app.request(
        '/api/trpc/onboarding.getState',
        {
          headers: { authorization: 'Bearer ' + subject },
        },
        environment,
      );
    const save = (
      subject: string,
      command: object,
      environment: ServerBindings = bindings,
    ) =>
      app.request(
        '/api/trpc/onboarding.savePreferences',
        {
          method: 'POST',
          headers: {
            authorization: 'Bearer ' + subject,
            'content-type': 'application/json',
          },
          body: JSON.stringify(command),
        },
        environment,
      );

    function accountData(
      subject: string,
      endpoint: 'export' | 'deletion',
      body?: object,
    ) {
      return app.request(
        '/api/account/' + endpoint,
        {
          headers: {
            ...(subject && { authorization: 'Bearer ' + subject }),
            ...(body && { 'content-type': 'application/json' }),
          },
          ...(body && { method: 'POST', body: JSON.stringify(body) }),
        },
        bindings,
      );
    }

    it('streams a private export across pages and purges learner data only after identity confirmation', async () => {
      const subject = 'user_account_data';
      const otherSubject = 'user_account_data_other';
      const lessonId = v7();
      const passId = v7();
      const [track, release] = [fixture.simplified, fixture.simplifiedRelease];
      await state(subject);
      await state(otherSubject);
      const {
        rows: [owner],
      } = await db.pool.query<{ id: string }>(
        "update unwash.users set timezone = 'UTC', locale = 'en-CA' where clerk_user_id = $1 returning id",
        [subject],
      );
      const userId = owner!.id;
      await db.pool.query(
        "insert into unwash.learning_profiles (user_id, track_id, pronunciation_system) values ($1, $2, 'pinyin')",
        [userId, track],
      );
      await db.pool.query(
        'insert into unwash.learning_plans (user_id, track_id, release_id, revision, ranking_saved) values ($1, $2, $3, $4, true)',
        [userId, track, release, v7()],
      );
      await db.pool.query(
        "insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at) values ($1, $2, '2026-12-21', 'UTC', $3, $4, now())",
        [lessonId, userId, track, release],
      );
      const direct = [
        [
          'diagnosis_sessions',
          `(user_id, track_id, release_id, content_version, algorithm_version, revision, answers)
          values ($1, $2, $3, 'v1', 'v1', $4, '{"estimate":"unknown"}')`,
          [userId, track, release, v7()],
        ],
        [
          'user_milestone_priorities',
          "(user_id, milestone_id, rank) values ($1, 'transit', 1)",
          [userId],
        ],
        [
          'learning_timezone_changes',
          `(user_id, id, timezone, saved_at, effective_at, prior_date, next_date)
          values ($1, $2, 'America/Vancouver', '2026-12-21', '2026-12-22', '2026-12-21', '2026-12-22')`,
          [userId, v7()],
        ],
        [
          'user_characters',
          "(user_id, track_id, character_id, state, queue_priority) values ($1, $2, 'han-8eca', 'learned', 0)",
          [userId, track],
        ],
        [
          'user_milestone_completions',
          "(user_id, milestone_id, lesson_id, rank) values ($1, 'transit', $2, 1)",
          [userId, lessonId],
        ],
        [
          'practice_attempts',
          `(user_id, pass_id, position, track_id, character_id, mode, result)
          select $1, $2, n, $3, 'han-8eca', 'today', 'got_it' from generate_series(1, 129) as n`,
          [userId, passId, track],
        ],
        [
          'practice_decisions',
          `(user_id, pass_id, track_id, character_id, choice)
          values ($1, $2, $3, 'han-8eca', 'keep_practicing')`,
          [userId, passId, track],
        ],
        [
          'character_requeues',
          `(user_id, operation_id, track_id, character_id, source)
          values ($1, $2, $3, 'han-8eca', 'library')`,
          [userId, v7(), track],
        ],
        [
          'weekly_reviews',
          "(user_id, week_start, timezone, items) values ($1, '2026-12-21', 'UTC', '[]')",
          [userId],
        ],
        [
          'weekly_reports',
          `(user_id, week_start, schema_version, report)
          values ($1, '2026-12-14', 1, '{"charactersLearned":5}')`,
          [userId],
        ],
        [
          'reminder_settings',
          "(user_id, minute_of_day, last_opened_at) values ($1, 1020, '2026-12-27T01:00Z')",
          [userId],
        ],
        [
          'push_subscriptions',
          "(id, user_id, endpoint, p256dh, auth) values ($1, $2, 'https://web.push.apple.com/secret-address', 'secret-p256dh', 'secret-auth')",
          [v7(), userId],
        ],
        [
          'operation_idempotency',
          `(user_id, operation_id, operation_name, input_hash, result, expires_at)
          values ($1, $2, 'test.receipt.v1', decode(repeat('00', 32), 'hex'), '{"saved":true}',
          to_timestamp(('x' || substr($2::uuid::text, 1, 8) || substr($2::uuid::text, 10, 4))::bit(48)::bigint / 1000.0) + interval '48 hours')`,
          [userId, v7()],
        ],
      ] as const;
      const descendants = [
        [
          'lesson_items',
          "(lesson_id, position, character_id) values ($1, 1, 'han-8eca')",
        ],
        [
          'learning_events',
          "(lesson_id, character_id, kind) values ($1, 'han-8eca', 'character_assigned')",
        ],
        ['lesson_warmups', "(lesson_id, items) values ($1, '[]')"],
      ] as const;
      for (const [table, values, parameters] of direct)
        await db.pool.query(`insert into unwash.${table} ${values}`, [
          ...parameters,
        ]);
      for (const [table, values] of descendants) {
        await db.pool.query(`insert into unwash.${table} ${values}`, [
          lessonId,
        ]);
      }

      expect((await accountData('', 'export')).status).toBe(401);
      expect(
        (await accountData('', 'deletion', { confirmation: 'DELETE' })).status,
      ).toBe(401);
      const response = await accountData(subject, 'export');
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('content-disposition')).toContain(
        'unwash-data.json',
      );
      const exported = (await response.json()) as Record<string, unknown[]>;
      expect(exported).toMatchObject({
        schemaVersion: 1,
        account: [{ timezone: 'UTC', locale: 'en-CA' }],
        diagnosis: [{ answers: { estimate: 'unknown' } }],
        lessonItems: [{ character_id: 'han-8eca' }],
        weeklyReports: [{ report: { charactersLearned: 5 } }],
        reminderSettings: [{ minute_of_day: 1020, devices: 1 }],
      });
      for (const name of [
        'learningProfile',
        'learningPlan',
        'milestonePriorities',
        'timezoneChanges',
        'characters',
        'lessons',
        'lessonEvents',
        'lessonWarmups',
        'milestoneCompletions',
        'practiceDecisions',
        'characterRequeues',
        'weeklyReviews',
      ])
        expect(exported[name], name).toHaveLength(1);
      expect(exported.practiceAttempts).toHaveLength(129);
      expect(exported.practiceAttempts!.at(-1)).toMatchObject({
        position: 129,
      });
      expect(JSON.stringify(exported)).not.toMatch(
        /clerk_user_id|input_hash|test.receipt|preference_revision|secret-/u,
      );
      const other = await accountData(otherSubject, 'export');
      expect(await other.json()).toMatchObject({
        practiceAttempts: [],
        weeklyReports: [],
      });

      deleteIdentity.mockReset();
      expect(
        (
          await accountData(subject, 'deletion', {
            confirmation: 'DELETE',
            userId: fixture.otherLearner,
          })
        ).status,
      ).toBe(400);
      expect(deleteIdentity).not.toHaveBeenCalled();
      deleteIdentity.mockRejectedValueOnce(
        new Error('Clerk temporarily unavailable'),
      );
      const pending = await accountData(subject, 'deletion', {
        confirmation: 'DELETE',
      });
      expect(pending.status).toBe(202);
      expect(await pending.json()).toEqual({ status: 'pending' });
      expect((await state(subject)).status).toBe(401);
      expect((await accountData(subject, 'export')).status).toBe(401);
      expect(
        (
          await db.pool.query(
            'select 1 from unwash.lesson_instances where id = $1',
            [lessonId],
          )
        ).rowCount,
      ).toBe(1);

      deleteIdentity.mockImplementationOnce(async (requested) => {
        expect(requested).toBe(subject);
        expect((await state(subject)).status).toBe(401);
        // Exercise a signed confirmation racing the successful provider response.
        expect((await webhook(delivery('user.deleted', subject))).status).toBe(
          204,
        );
      });
      const done = await accountData(subject, 'deletion', {
        confirmation: 'DELETE',
      });
      expect(await done.json()).toEqual({ status: 'complete' });
      const repeated = await accountData(subject, 'deletion', {
        confirmation: 'DELETE',
      });
      expect(await repeated.json()).toEqual({ status: 'complete' });
      expect(deleteIdentity).toHaveBeenCalledTimes(2);
      expect((await webhook(delivery('user.updated', subject))).status).toBe(
        204,
      );
      expect((await state(subject)).status).toBe(401);
      for (const table of [
        'learning_profiles',
        'learning_plans',
        'lesson_instances',
        ...direct.map(([name]) => name),
      ])
        expect(
          (
            await db.pool.query(
              `select 1 from unwash.${table} where user_id = $1`,
              [userId],
            )
          ).rowCount,
          table,
        ).toBe(0);
      for (const table of ['lesson_items', 'learning_events', 'lesson_warmups'])
        expect(
          (
            await db.pool.query(
              `select 1 from unwash.${table} where lesson_id = $1`,
              [lessonId],
            )
          ).rowCount,
          table,
        ).toBe(0);
      const marker = await db.pool.query(
        'select erasure_complete, timezone, locale, onboarding_status, created_at = deleted_at as minimal from unwash.users where id = $1',
        [userId],
      );
      expect(marker.rows).toEqual([
        {
          erasure_complete: true,
          timezone: null,
          locale: null,
          onboarding_status: 'not_started',
          minimal: true,
        },
      ]);
      expect((await state(otherSubject)).status).toBe(200);
      await expect(
        runtime.query('delete from unwash.users where clerk_user_id = $1', [
          otherSubject,
        ]),
      ).rejects.toMatchObject({ code: '42501' });
      await expect(
        runtime.query('select unwash.purge_deleted_account($1)', [
          otherSubject,
        ]),
      ).rejects.toThrow('The account must be blocked before erasure');
    });

    it('converges concurrent lazy entry and repeated webhooks, and honors terminal deletions', async () => {
      const subject = 'user_concurrent';
      const creation = delivery('user.created', subject);
      const responses = await Promise.all([
        state(subject),
        state(subject),
        webhook(creation),
        webhook(creation),
      ]);
      expect(responses.map((response) => response.status)).toEqual([
        200, 200, 204, 204,
      ]);
      expect(
        (
          await db.pool.query(
            'select id from unwash.users where clerk_user_id = $1',
            [subject],
          )
        ).rowCount,
      ).toBe(1);

      for (const deleted of [subject, 'user_delete_first']) {
        expect((await webhook(delivery('user.deleted', deleted))).status).toBe(
          204,
        );
        const original = (
          await db.pool.query(
            'select id, deleted_at from unwash.users where clerk_user_id = $1',
            [deleted],
          )
        ).rows;
        await Promise.all([
          webhook(delivery('user.updated', deleted)),
          webhook(delivery('user.deleted', deleted)),
        ]);
        expect((await state(deleted)).status).toBe(401);
        expect(
          (
            await db.pool.query(
              'select id, deleted_at from unwash.users where clerk_user_id = $1',
              [deleted],
            )
          ).rows,
        ).toEqual(original);
      }
    });

    it('asks Clerk to retry a verified delivery when persistence fails', async () => {
      const subject = 'user_retry_delivery';
      const request = delivery('user.created', subject);
      const failing = createApp({
        database: () => {
          throw new Error('Database offline');
        },
      });
      expect(
        (await failing.request('/api/webhooks/clerk', request, bindings))
          .status,
      ).toBe(500);
      expect((await webhook(request)).status).toBe(204);
      expect(
        (
          await db.pool.query(
            'select id from unwash.users where clerk_user_id = $1',
            [subject],
          )
        ).rowCount,
      ).toBe(1);
    });

    it('resumes track and pronunciation, guards cross-account access and rejects racing stale drafts', async () => {
      const subject = 'user_preferences';
      const track = {
        step: 'track',
        track: 'mandarin-traditional',
        operationId: v7(),
        revision: null,
      };
      expect(
        (
          await save(subject, track, {
            ...bindings,
            APP_ENV: 'preview',
            CLERK_AUTHORIZED_PARTIES: 'https://preview.example.com',
          })
        ).status,
      ).toBe(400);
      expect(
        (await save(subject, { ...track, userId: fixture.learner })).status,
      ).toBe(400);
      expect(
        (
          await save(subject, {
            step: 'pronunciation',
            pronunciation: 'zhuyin',
            operationId: v7(),
            revision: null,
          })
        ).status,
      ).toBe(400);
      const initial = await Promise.all([
        save(subject, track),
        save(subject, track),
      ]);
      expect(initial.map((response) => response.status)).toEqual([200, 200]);
      expect(await (await state(subject)).json()).toMatchObject({
        result: {
          data: {
            nextStep: 'pronunciation',
            track: track.track,
            revision: track.operationId,
            pronunciation: null,
          },
        },
      });
      expect(
        (
          await db.pool.query(
            'select p.* from unwash.learning_profiles p join unwash.users u on u.id = p.user_id where u.clerk_user_id = $1',
            [subject],
          )
        ).rowCount,
      ).toBe(0);

      const pronunciation = {
        step: 'pronunciation',
        pronunciation: 'zhuyin',
        operationId: v7(),
        revision: track.operationId,
      };
      expect(
        (await save(subject, { ...pronunciation, pronunciation: 'invalid' }))
          .status,
      ).toBe(400);
      expect(
        (await save(subject, { ...track, track: 'mandarin-simplified' }))
          .status,
      ).toBe(409);
      const contenders = [
        pronunciation,
        { ...pronunciation, operationId: v7() },
      ];
      const results = await Promise.all(
        contenders.map((input) => save(subject, input)),
      );
      expect(results.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      const winner = contenders[results.findIndex((response) => response.ok)]!;
      const retry = await save(subject, winner);
      expect(retry.status).toBe(200);
      expect(await retry.json()).toMatchObject({
        result: {
          data: {
            nextStep: 'placement',
            track: track.track,
            pronunciation: 'zhuyin',
            revision: winner.operationId,
          },
        },
      });

      const lateRetry = await save(subject, track);
      expect(await lateRetry.json()).toMatchObject({
        result: {
          data: { nextStep: 'placement', revision: winner.operationId },
        },
      });
      expect(await (await state('user_another_learner')).json()).toMatchObject({
        result: { data: { nextStep: 'track', track: null, revision: null } },
      });
      expect(
        (
          await db.pool.query(
            `select count(*)::int as count from unwash.operation_idempotency o
      join unwash.users u on u.id = o.user_id where u.clerk_user_id = $1`,
            [subject],
          )
        ).rows,
      ).toEqual([{ count: 2 }]);
      expect(
        (
          await db.pool.query(
            `select p.learning_started_at, u.onboarding_status from unwash.learning_profiles p
      join unwash.users u on u.id = p.user_id where u.clerk_user_id = $1`,
            [subject],
          )
        ).rows,
      ).toEqual([
        { learning_started_at: null, onboarding_status: 'in_progress' },
      ]);
    });
  },
);
