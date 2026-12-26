import { createHmac } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import type { ServerBindings } from '../src/environment';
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
        (await save(subject, track, { ...bindings, APP_ENV: 'preview' }))
          .status,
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
