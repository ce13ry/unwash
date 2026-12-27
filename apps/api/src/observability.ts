import { timingSafeEqual } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { z } from 'zod';
import type { ServerBindings } from './environment';

export type ProductEvent =
  'onboarding_completed' | 'lesson_completed' | 'weekly_review_completed';

export type ErrorArea =
  'api' | 'lesson_creation' | 'clerk_webhook' | 'database_health' | 'client';

const asset = /^[\w-]{1,80}-[\w-]{8}\.js$/u;
const position = z.int().min(1).max(20_000_000);
export const clientReport = z.strictObject({
  kind: z.enum(['react', 'error', 'rejection']),
  frames: z
    .array(
      z.strictObject({
        file: z.string().regex(asset),
        line: position,
        column: position,
      }),
    )
    .max(8),
});

type Frame = { abs_path: string; lineno: number; colno: number; in_app: true };

function serverFrames(error: unknown): Frame[] {
  if (!(error instanceof Error) || typeof error.stack !== 'string') return [];
  return error.stack
    .split('\n')
    .slice(1, 17)
    .flatMap((line) => {
      const match =
        /(?:[/\\]api\.func[/\\]|\/var\/task\/)index\.js:(\d{1,8}):(\d{1,8})\)?$/u.exec(
          line,
        );
      if (!match) return [];
      return [
        {
          abs_path: 'app:///api/index.js',
          lineno: Number(match[1]),
          colno: Number(match[2]),
          in_app: true as const,
        },
      ];
    })
    .slice(0, 8)
    .reverse();
}

function sentryDestination(dsn?: string) {
  if (!dsn) return;
  try {
    const url = new URL(dsn);
    if (
      url.protocol !== 'https:' ||
      !/^o\d+\.ingest(?:\.(?:us|de))?\.sentry\.io$/u.test(url.hostname) ||
      !/^\/[1-9]\d*$/u.test(url.pathname) ||
      !/^[a-f0-9]{32}$/u.test(url.username) ||
      url.port ||
      url.password ||
      url.search ||
      url.hash
    )
      return;
    return {
      dsn: url.href,
      endpoint: url.origin + '/api' + url.pathname + '/envelope/',
    };
  } catch {
    return;
  }
}

export function probeAuthorized(input: string | null, token?: string) {
  if (!token || token.length < 32 || !input) return false;
  const expected = Buffer.from('Bearer ' + token);
  const actual = Buffer.from(input);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export type ObservabilityOptions = {
  fetch?: typeof fetch;
  schedule?: (task: Promise<void>) => void;
  random?: () => number;
  now?: () => Date;
};

export function createObservability(options: ObservabilityOptions = {}) {
  const send = options.fetch ?? fetch;
  const now = options.now ?? (() => new Date());
  const random = options.random ?? Math.random;
  const schedule =
    options.schedule ??
    ((task) => {
      if (process.env.VERCEL === '1') waitUntil(task);
    });
  const usage = {
    sentry: { window: -1, count: 0, cap: 10 },
    client: { window: -1, count: 0, cap: 3 },
    posthog: { window: -1, count: 0, cap: 120 },
  };

  function take(provider: keyof typeof usage, instant: Date) {
    const budget = usage[provider];
    const window = Math.floor(instant.getTime() / 60_000);
    if (budget.window !== window) {
      budget.window = window;
      budget.count = 0;
    }
    if (budget.count >= budget.cap) return false;
    budget.count++;
    return true;
  }

  function deliver(
    provider: 'sentry' | 'posthog',
    url: string,
    type: string,
    body: string,
  ) {
    const task = Promise.resolve().then(async () => {
      try {
        const response = await send(url, {
          method: 'POST',
          headers: { 'content-type': type },
          body,
          redirect: 'error',
          signal: AbortSignal.timeout(1500),
        });
        await response.body?.cancel();
        if (!response.ok)
          console.error(
            JSON.stringify({
              code: 'TELEMETRY_DELIVERY_FAILED',
              provider,
              status: response.status,
            }),
          );
      } catch {
        console.error(
          JSON.stringify({ code: 'TELEMETRY_DELIVERY_FAILED', provider }),
        );
      }
    });
    try {
      schedule(task);
    } catch {
      // Telemetry is best effort. Application responses never depend on it.
    }
  }

  function sentry(
    bindings: ServerBindings,
    area: ErrorArea,
    requestId: string,
    frames: Frame[],
  ) {
    const destination = sentryDestination(bindings.SENTRY_DSN);
    const release = bindings.OBSERVABILITY_RELEASE;
    if (!destination || !release || !/^[\w.-]{1,80}$/u.test(release)) return;
    const instant = now();
    if (random() >= (area === 'client' ? 0.1 : 0.25)) return;
    if (area === 'client' && !take('client', instant)) return;
    if (!take('sentry', instant)) return;
    const eventId = crypto.randomUUID().replaceAll('-', '');
    const payload = {
      event_id: eventId,
      timestamp: instant.toISOString(),
      platform: 'javascript',
      environment: bindings.APP_ENV,
      level: 'error',
      release,
      tags: {
        area,
        ...(z.uuid().safeParse(requestId).success
          ? { request_id: requestId }
          : {}),
      },
      fingerprint: ['unwash', area],
      exception: {
        values: [
          {
            type: 'UnwashError',
            value: area,
            ...(frames.length ? { stacktrace: { frames } } : {}),
          },
        ],
      },
    };
    deliver(
      'sentry',
      destination.endpoint,
      'application/x-sentry-envelope',
      [
        JSON.stringify({
          event_id: eventId,
          dsn: destination.dsn,
          sent_at: instant.toISOString(),
        }),
        JSON.stringify({ type: 'event', content_type: 'application/json' }),
        JSON.stringify(payload),
      ].join('\n'),
    );
  }

  return {
    error(
      bindings: ServerBindings,
      area: Exclude<ErrorArea, 'client'>,
      requestId: string,
      error?: unknown,
    ) {
      sentry(bindings, area, requestId, serverFrames(error));
    },
    client(
      bindings: ServerBindings,
      requestId: string,
      input: z.infer<typeof clientReport>,
    ) {
      sentry(
        bindings,
        'client',
        requestId,
        input.frames
          .map<Frame>(({ file, line, column }) => ({
            abs_path: 'app:///assets/' + file,
            lineno: line,
            colno: column,
            in_app: true,
          }))
          .reverse(),
      );
    },
    product(bindings: ServerBindings, event: ProductEvent) {
      const key = bindings.POSTHOG_PROJECT_TOKEN;
      const region = bindings.POSTHOG_REGION;
      if (
        !key ||
        !/^phc_[A-Za-z0-9_-]{12,160}$/u.test(key) ||
        (region !== 'us' && region !== 'eu')
      )
        return;
      const instant = now();
      if (!take('posthog', instant)) return;
      const id = crypto.randomUUID();
      deliver(
        'posthog',
        `https://${region}.i.posthog.com/capture/`,
        'application/json',
        JSON.stringify({
          api_key: key,
          event,
          distinct_id: id,
          timestamp: new Date(
            Math.floor(instant.getTime() / 60_000) * 60_000,
          ).toISOString(),
          properties: {
            schema_version: 1,
            environment: bindings.APP_ENV,
            $process_person_profile: false,
            $geoip_disable: true,
          },
        }),
      );
    },
  };
}
