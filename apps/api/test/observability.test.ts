import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import type { ServerBindings } from '../src/environment';
import { createObservability } from '../src/observability';

const requestId = '00000000-0000-4000-8000-000000000000';
const token = 'fixture-observability-probe-token-123';
const origin = 'http://localhost:5173';
const bindings: ServerBindings = {
  APP_ENV: 'local',
  CLERK_AUTHORIZED_PARTIES: origin,
  CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
  CLERK_SECRET_KEY: 'sk_test_fixture',
  DATABASE_URL: 'postgresql://fixture.invalid/unwash',
  OBSERVABILITY_PROBE_TOKEN: token,
  OBSERVABILITY_RELEASE: 'fixture-123',
  OBSERVABILITY_CLIENT_ERRORS: '1',
  SENTRY_DSN: 'https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@o1.ingest.sentry.io/1',
  POSTHOG_PROJECT_TOKEN: 'phc_fixture1234567890',
  POSTHOG_REGION: 'eu',
};

function transport() {
  const tasks: Promise<void>[] = [];
  const send = vi.fn<typeof fetch>(
    async () => new Response(null, { status: 200 }),
  );
  return {
    tasks,
    send,
    options: {
      fetch: send,
      schedule: (task: Promise<void>) => tasks.push(task),
      random: () => 0,
      now: () => new Date('2026-12-26T15:02:34Z'),
    },
  };
}

afterEach(() => vi.restoreAllMocks());

it('keeps database connectivity private and sanitizes database and provider failure', async () => {
  const logs = vi.spyOn(console, 'info').mockImplementation(() => {});
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { send, tasks, options } = transport();
  send.mockResolvedValueOnce(
    new Response('private vendor response', { status: 429 }),
  );
  const failure = new Error('private database URL');
  failure.stack =
    'Error: private database URL\n    at query (/var/task/index.js:10:20)';
  const databasePing = vi.fn(async () => {}).mockRejectedValueOnce(failure);
  const app = createApp({
    createRequestId: () => requestId,
    databasePing,
    observability: options,
  });
  const probe = '/api/health/database';
  expect((await app.request(probe, {}, bindings)).status).toBe(404);
  expect(databasePing).not.toHaveBeenCalled();
  const headers = {
    authorization: `Bearer ${token}`,
    'x-request-id': 'caller-id',
  };
  const unavailable = await app.request(probe, { headers }, bindings);
  expect(unavailable.status).toBe(503);
  expect(unavailable.headers.get('x-request-id')).toBe(requestId);
  expect(await unavailable.json()).toEqual({ status: 'unavailable' });
  expect((await app.request(probe, { headers }, bindings)).status).toBe(200);
  await Promise.all(tasks);

  expect(send).toHaveBeenCalledOnce();
  const [url, init] = send.mock.calls[0]!;
  expect(url).toBe('https://o1.ingest.sentry.io/api/1/envelope/');
  const body = String(init?.body);
  expect(JSON.parse(body.split('\n')[2]!)).toMatchObject({
    release: 'fixture-123',
    tags: { area: 'database_health', request_id: requestId },
    exception: {
      values: [
        {
          value: 'database_health',
          stacktrace: {
            frames: [
              { abs_path: 'app:///api/index.js', lineno: 10, colno: 20 },
            ],
          },
        },
      ],
    },
  });
  expect(JSON.parse(String(logs.mock.calls[0]?.[0]))).toMatchObject({
    code: 'API_REQUEST_FAILED',
    area: 'database_health',
    requestId,
    status: 503,
    durationMs: expect.any(Number),
  });
  expect(errors).toHaveBeenCalledExactlyOnceWith(
    '{"code":"TELEMETRY_DELIVERY_FAILED","provider":"sentry","status":429}',
  );
  expect(
    JSON.stringify([body, logs.mock.calls, errors.mock.calls]),
  ).not.toMatch(/caller-id|private|\/var\/task/u);
});

it('only accepts bounded first-party browser reports and caps client intake', async () => {
  const { send, tasks, options } = transport();
  const app = createApp({ observability: options });
  const path = '/api/telemetry/client-error';
  const good = {
    kind: 'react',
    frames: [{ file: 'index-AbCd1234.js', line: 11, column: 9 }],
  };
  const post = (body: unknown, from = origin, config = bindings) =>
    app.request(
      path,
      {
        method: 'POST',
        headers: { origin: from, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
      config,
    );
  expect(
    (await post(good, origin, { ...bindings, SENTRY_DSN: '' })).status,
  ).toBe(404);
  expect(
    (await post(good, origin, { ...bindings, OBSERVABILITY_CLIENT_ERRORS: '' }))
      .status,
  ).toBe(404);
  expect((await post(good, 'https://other.example.com')).status).toBe(403);
  expect((await post({ ...good, message: 'learner submission' })).status).toBe(
    400,
  );
  expect((await post('x'.repeat(4096))).status).toBe(413);
  for (let i = 0; i < 5; i++) expect((await post(good)).status).toBe(204);
  await Promise.all(tasks);
  expect(send).toHaveBeenCalledTimes(3);
  expect(String(send.mock.calls[0]?.[1]?.body)).toContain(
    'app:///assets/index-AbCd1234.js',
  );
});

it('samples errors and bounds aggregate-only product events without learner identity', async () => {
  const { send, tasks, options } = transport();
  const missedSample = createObservability({ ...options, random: () => 0.5 });
  missedSample.error(bindings, 'api', requestId);
  const telemetry = createObservability(options);
  telemetry.error(
    { ...bindings, SENTRY_DSN: 'https://untrusted.example/1' },
    'api',
    requestId,
  );
  telemetry.product(
    { ...bindings, POSTHOG_REGION: 'invalid' },
    'onboarding_completed',
  );
  for (let i = 0; i < 12; i++)
    telemetry.error(bindings, 'lesson_creation', requestId);
  for (let i = 0; i < 122; i++)
    telemetry.product(bindings, 'weekly_review_completed');
  await Promise.all(tasks);
  expect(send).toHaveBeenCalledTimes(130);
  const analytics = send.mock.calls.slice(10);
  const events = analytics.map(([url, init]) => {
    expect(url).toBe('https://eu.i.posthog.com/capture/');
    return JSON.parse(String(init?.body));
  });
  for (const event of events)
    expect(event).toEqual({
      api_key: bindings.POSTHOG_PROJECT_TOKEN,
      event: 'weekly_review_completed',
      distinct_id: expect.stringMatching(/^[a-f0-9-]{36}$/u),
      timestamp: '2026-12-26T15:02:00.000Z',
      properties: {
        schema_version: 1,
        environment: 'local',
        $process_person_profile: false,
        $geoip_disable: true,
      },
    });
  expect(new Set(events.map((event) => event.distinct_id)).size).toBe(120);
});
