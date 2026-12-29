import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import type { ServerBindings } from '../src/environment';

const requestId = '00000000-0000-4000-8000-000000000000';
const bindings: ServerBindings = {
  APP_ENV: 'local',
  CLERK_AUTHORIZED_PARTIES: 'http://localhost:5173',
  CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
  CLERK_SECRET_KEY: 'sk_test_fixture',
  DATABASE_URL: 'postgresql://fixture.invalid/unwash',
};

afterEach(() => vi.restoreAllMocks());

describe('S01 API contract', () => {
  it('returns public health with a canonical request ID', async () => {
    const app = createApp({ createRequestId: () => requestId });
    const response = await app.request('/api/health', {}, bindings);

    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBe(requestId);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('sends reminders only for the schedule and reports only counts', async () => {
    const secret = 'fixture-cron-secret-0123456789-0123456789';
    const configured = {
      ...bindings,
      CRON_SECRET: secret,
      VAPID_PUBLIC_KEY: 'public',
      VAPID_PRIVATE_KEY: 'private',
    };
    const execute = vi.fn(async () => ({ rows: [] }));
    const app = createApp({ database: () => ({ execute }) as never });
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const run = (authorization: string | null, env: ServerBindings) =>
      app.request(
        '/api/reminders/send',
        {
          method: 'POST',
          headers: authorization ? { authorization } : {},
        },
        env,
      );

    expect((await run(null, configured)).status).toBe(401);
    expect((await run('Bearer wrong', configured)).status).toBe(401);
    expect((await run('Bearer ', { ...bindings })).status).toBe(401);
    expect((await run('Bearer undefined', { ...bindings })).status).toBe(401);
    expect(
      (await run('Bearer short', { ...configured, CRON_SECRET: 'short' }))
        .status,
    ).toBe(401);
    expect(execute).not.toHaveBeenCalled();

    // Past answers are cleared even when push messages are not set up.
    expect(
      (await run('Bearer ' + secret, { ...bindings, CRON_SECRET: secret }))
        .status,
    ).toBe(503);
    expect(execute).toHaveBeenCalledTimes(2);

    execute.mockClear();
    info.mockClear();
    const response = await run('Bearer ' + secret, configured);
    expect(response.status).toBe(200);
    const counts = { claimed: 0, sent: 0, gone: 0, failed: 0 };
    expect(await response.json()).toEqual(counts);
    expect(execute).toHaveBeenCalledTimes(3);
    expect(info.mock.calls).toEqual([
      [JSON.stringify({ code: 'DAILY_REMINDERS_SENT', ...counts })],
    ]);

    // A failed cleanup is logged and does not stop the reminders.
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    execute.mockRejectedValueOnce(new Error('Database is busy'));
    expect((await run('Bearer ' + secret, configured)).status).toBe(200);
    expect(error.mock.calls).toEqual([
      [JSON.stringify({ code: 'PAST_ANSWERS_NOT_CLEARED' })],
    ]);
  });

  it('returns JSON for unmatched API paths', async () => {
    const createRequestId = vi.fn(() => requestId);
    const app = createApp({ createRequestId });
    for (const path of ['/api', '/api/nope']) {
      const response = await app.request(path, {}, bindings);
      const body = (await response.json()) as {
        error: { requestId: string };
      };

      expect(response.status).toBe(404);
      expect(response.headers.get('x-request-id')).toBe(requestId);
      expect(response.headers.get('content-type')).toContain(
        'application/json',
      );
      expect(body.error.requestId).toBe(response.headers.get('x-request-id'));
      expect(JSON.stringify(body)).not.toContain('<html');
      expect(createRequestId).toHaveBeenCalledOnce();
      createRequestId.mockClear();
    }
  });

  it('normalizes every symbolic invalid-auth fixture to UNAUTHORIZED', async () => {
    const fixturePath = fileURLToPath(
      new URL('../../../docs/fixtures/s01/auth-cases.json', import.meta.url),
    );
    const fixture = JSON.parse(await readFile(fixturePath, 'utf8')) as {
      cases: Array<{
        authorization: string | null;
        expectedAppCode?: string;
        id: string;
      }>;
    };
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const testCase of fixture.cases.filter(
      (candidate) => candidate.expectedAppCode === 'UNAUTHORIZED',
    )) {
      const app = createApp({
        createRequestId: () => requestId,
        verifyAuth: async () => {
          if (testCase.id === 'missing') return null;
          throw new Error(`Rejected fixture category: ${testCase.id}`);
        },
      });
      const response = await app.request(
        '/api/trpc/auth.me',
        {
          headers: testCase.authorization
            ? { authorization: testCase.authorization }
            : {},
        },
        bindings,
      );
      const body = (await response.json()) as {
        error: { data: { appCode: string; requestId: string } };
      };

      expect(response.status, testCase.id).toBe(401);
      expect(body.error.data, testCase.id).toMatchObject({
        appCode: 'UNAUTHORIZED',
        requestId,
      });
      expect(JSON.stringify(body), testCase.id).not.toContain(
        testCase.authorization ?? 'fixture-never-present',
      );
    }
  });

  it('returns bounded metadata for malformed tRPC JSON', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp({
      createRequestId: () => requestId,
      verifyAuth: async () => ({ subject: 'user_fixture_alpha' }),
    });
    const response = await app.request(
      '/api/trpc/auth.me?input=%7Bnot-json',
      {},
      bindings,
    );
    const body = (await response.json()) as {
      error: { data: { appCode: string; requestId: string } };
    };

    expect(response.status).toBe(400);
    expect(body.error.data).toMatchObject({
      appCode: 'INVALID_REQUEST',
      requestId,
    });
    expect(JSON.stringify(body)).not.toContain('stack');
  });

  it('rejects oversized API bodies before authentication or parsing', async () => {
    const verifyAuth = vi.fn(async () => null);
    const app = createApp({ createRequestId: () => requestId, verifyAuth });
    const body = ' '.repeat(1024 * 1024 + 1);
    for (const path of [
      '/api/trpc/practice.recordPass',
      '/api/webhooks/clerk',
    ]) {
      const response = await app.request(
        path,
        {
          method: 'POST',
          body,
          headers: { 'content-type': 'application/json' },
        },
        bindings,
      );
      expect(response.status).toBe(413);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toMatchObject({
        error: { code: 'PAYLOAD_TOO_LARGE', requestId },
      });
    }
    expect(verifyAuth).not.toHaveBeenCalled();
  });

  it('keeps unrecognized procedure paths out of operational logs', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp({ createRequestId: () => requestId });
    const response = await app.request(
      '/api/trpc/unknown.learner-example',
      {},
      bindings,
    );
    expect(response.status).toBe(404);
    expect(log.mock.calls).toEqual([
      [JSON.stringify({ code: 'NOT_FOUND', requestId })],
    ]);
  });

  it('returns only the subject established by the verifier', async () => {
    const databasePing = vi.fn(async () => undefined);
    const app = createApp({
      createRequestId: () => requestId,
      databasePing,
      verifyAuth: async () => ({ subject: 'user_fixture_alpha' }),
    });
    const response = await app.request(
      '/api/trpc/auth.me',
      { headers: { 'x-user-id': 'user_fixture_beta' } },
      bindings,
    );
    const body = (await response.json()) as { result: { data: unknown } };

    expect(response.status).toBe(200);
    expect(body.result.data).toEqual({ subject: 'user_fixture_alpha' });
    expect(JSON.stringify(body)).not.toContain('user_fixture_beta');
    expect(databasePing).not.toHaveBeenCalled();
  });

  it('keeps the database diagnostic authenticated and non-production', async () => {
    const databasePing = vi.fn(async () => undefined);
    const app = createApp({
      createRequestId: () => requestId,
      databasePing,
      verifyAuth: async () => ({ subject: 'user_fixture_alpha' }),
    });
    const response = await app.request(
      '/api/trpc/diagnostic.database',
      {},
      bindings,
    );

    expect(response.status).toBe(200);
    expect(databasePing).toHaveBeenCalledOnce();
    expect(await response.json()).toMatchObject({
      result: { data: { status: 'ok' } },
    });
  });

  it('returns a bounded error when the database is unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = createApp({
      createRequestId: () => requestId,
      verifyAuth: async () => ({ subject: 'user_fixture_alpha' }),
    });
    const response = await app.request(
      '/api/trpc/diagnostic.database',
      {},
      {
        ...bindings,
        DATABASE_URL: 'postgresql://fixture_user:fixture_pw@127.0.0.1:1/unwash',
      },
    );
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.data).toMatchObject({
      appCode: 'DATABASE_UNAVAILABLE',
      requestId,
    });
    expect(text).not.toMatch(/fixture_user|fixture_pw|127\.0\.0\.1|ECONN/);
  });
});
