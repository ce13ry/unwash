import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { verifyWebhook } from '@clerk/backend/webhooks';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { openAccountExport } from './account-export';
import {
  ensureUser,
  getDeletionStatus,
  purgeConfirmedAccount,
  tombstoneUser,
} from './accounts';
import type { AuthVerifier } from './auth';
import { deleteClerkIdentity, verifyClerkRequest } from './auth';
import { createDatabasePing, getDatabase } from './database/client';
import {
  validateServerEnvironment,
  type ServerBindings,
  type ServerEnvironment,
} from './environment';
import {
  clientReport,
  createObservability,
  probeAuthorized,
  type ObservabilityOptions,
} from './observability';
import { createPushSender } from './push';
import { clearPastAnswers } from './past-answers';
import { sendDueReminders } from './reminder-sender';
import { appRouter } from './trpc';

type Variables = {
  requestId: string;
  accountSubject: string;
  accountEnvironment: ServerEnvironment;
};

type AppDependencies = {
  createRequestId?: () => string;
  databasePing?: () => Promise<void>;
  verifyAuth?: AuthVerifier;
  database?: typeof getDatabase;
  clock?: () => Date;
  deleteIdentity?: typeof deleteClerkIdentity;
  observability?: ObservabilityOptions;
};

type ErrorCode =
  | 'INTERNAL_ERROR'
  | 'NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNAUTHORIZED';
const webhookSubject = z.string().min(1).max(255).regex(/^\S+$/u);
const deletionConfirmation = z.strictObject({
  confirmation: z.literal('DELETE'),
});

function errorBody(code: ErrorCode, message: string, requestId: string) {
  return { error: { code, message, requestId } };
}

export function createApp(dependencies: AppDependencies = {}) {
  const app = new Hono<{ Bindings: ServerBindings; Variables: Variables }>();
  const createRequestId =
    dependencies.createRequestId ?? (() => crypto.randomUUID());
  const verifyAuth = dependencies.verifyAuth ?? verifyClerkRequest;
  const database = dependencies.database ?? getDatabase;
  const deleteIdentity = dependencies.deleteIdentity ?? deleteClerkIdentity;
  const telemetry = createObservability(dependencies.observability);
  const authenticate = async (
    request: Request,
    environment: ServerEnvironment,
  ) => {
    try {
      return (await verifyAuth(request, environment))?.subject ?? null;
    } catch {
      return null;
    }
  };

  const requestIdMiddleware: MiddlewareHandler<{
    Bindings: ServerBindings;
    Variables: Variables;
  }> = async (context, next) => {
    const existingRequestId = context.get('requestId');
    if (existingRequestId) {
      await next();
      return;
    }

    const requestId = createRequestId().toLowerCase();
    context.set('requestId', requestId);
    const started = performance.now();
    await next();
    context.res.headers.set('x-request-id', requestId);
    context.res.headers.set('cache-control', 'no-store');
    if (context.res.status >= 500) {
      const path = context.req.path;
      const procedure = path.startsWith('/api/trpc/') ? path.slice(10) : '';
      console.info(
        JSON.stringify({
          code: 'API_REQUEST_FAILED',
          requestId,
          status: context.res.status,
          durationMs: Math.round(performance.now() - started),
          area: Object.hasOwn(appRouter._def.procedures, procedure)
            ? procedure
            : path === '/api/webhooks/clerk'
              ? 'clerk_webhook'
              : path === '/api/health/database'
                ? 'database_health'
                : 'api',
        }),
      );
    }
  };

  app.use('/api', requestIdMiddleware);
  app.use('/api/*', requestIdMiddleware);
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: 1024 * 1024,
      onError: (context) =>
        context.json(
          errorBody(
            'PAYLOAD_TOO_LARGE',
            'The request body is too large.',
            context.get('requestId'),
          ),
          413,
        ),
    }),
  );

  app.get('/api/health', (context) => {
    validateServerEnvironment(context.env);
    return context.json({ status: 'ok' as const });
  });

  app.get('/api/health/database', async (context) => {
    if (
      !probeAuthorized(
        context.req.header('authorization') ?? null,
        context.env.OBSERVABILITY_PROBE_TOKEN,
      )
    )
      return context.json({ status: 'unavailable' }, 404);
    const { databaseUrl } = validateServerEnvironment(context.env);
    try {
      await (dependencies.databasePing ?? createDatabasePing(databaseUrl))();
      return context.json({ status: 'ok' });
    } catch (error) {
      telemetry.error(
        context.env,
        'database_health',
        context.get('requestId'),
        error,
      );
      return context.json({ status: 'unavailable' }, 503);
    }
  });

  app.post(
    '/api/telemetry/client-error',
    bodyLimit({ maxSize: 4096, onError: (context) => context.body(null, 413) }),
    async (context) => {
      if (
        context.env.OBSERVABILITY_CLIENT_ERRORS !== '1' ||
        !context.env.SENTRY_DSN ||
        !context.env.OBSERVABILITY_RELEASE
      )
        return context.body(null, 404);
      const environment = validateServerEnvironment(context.env);
      if (
        !environment.authorizedParties.includes(
          context.req.header('origin') ?? '',
        )
      )
        return context.body(null, 403);
      const result = clientReport.safeParse(
        await context.req.json().catch(() => null),
      );
      if (!result.success) return context.body(null, 400);
      telemetry.client(context.env, context.get('requestId'), result.data);
      return context.body(null, 204);
    },
  );

  const unauthorized = (requestId: string) =>
    errorBody('UNAUTHORIZED', 'Sign in to manage your account.', requestId);

  app.use('/api/account/*', async (context, next) => {
    const environment = validateServerEnvironment(context.env);
    const subject = await authenticate(context.req.raw, environment);
    if (!subject)
      return context.json(unauthorized(context.get('requestId')), 401);
    context.set('accountEnvironment', environment);
    context.set('accountSubject', subject);
    await next();
  });

  app.get('/api/account/export', async (context) => {
    const stream = await openAccountExport(
      database(context.get('accountEnvironment').databaseUrl),
      context.get('accountSubject'),
    );
    if (!stream)
      return context.json(unauthorized(context.get('requestId')), 401);
    return new Response(stream, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': 'attachment; filename="unwash-data.json"',
      },
    });
  });

  app.get('/api/account/deletion', async (context) => {
    const status = await getDeletionStatus(
      database(context.get('accountEnvironment').databaseUrl),
      context.get('accountSubject'),
    );
    return context.json({ status });
  });

  app.post('/api/account/deletion', async (context) => {
    const confirmation = deletionConfirmation.safeParse(
      await context.req.json().catch(() => null),
    );
    const requestId = context.get('requestId');
    if (!confirmation.success)
      return context.json(
        errorBody('INVALID_REQUEST', 'Type DELETE to confirm.', requestId),
        400,
      );

    const environment = context.get('accountEnvironment');
    const subject = context.get('accountSubject');
    const db = database(environment.databaseUrl);
    await tombstoneUser(db, subject);
    if ((await getDeletionStatus(db, subject)) === 'complete')
      return context.json({ status: 'complete' });

    try {
      await deleteIdentity(subject, environment);
      await purgeConfirmedAccount(db, subject);
      return context.json({ status: 'complete' });
    } catch (error) {
      console.error(
        JSON.stringify({ code: 'ACCOUNT_DELETION_PENDING', requestId }),
      );
      telemetry.error(context.env, 'api', requestId, error);
      return context.json({ status: 'pending' }, 202);
    }
  });

  app.post('/api/webhooks/clerk', async (context) => {
    const signingSecret = context.env.CLERK_WEBHOOK_SIGNING_SECRET?.trim();
    if (!signingSecret)
      throw new Error('Clerk webhook signing secret is missing.');
    const requestId = context.get('requestId');
    const invalid = () =>
      context.json(
        errorBody(
          'INVALID_REQUEST',
          'The webhook request was invalid.',
          requestId,
        ),
        400,
      );
    let event: Awaited<ReturnType<typeof verifyWebhook>>;
    try {
      event = await verifyWebhook(context.req.raw, { signingSecret });
    } catch {
      return invalid();
    }
    switch (event.type) {
      case 'user.created':
      case 'user.updated':
      case 'user.deleted': {
        const subject = webhookSubject.safeParse(event.data?.id);
        if (!subject.success) return invalid();
        const db = database(validateServerEnvironment(context.env).databaseUrl);
        if (event.type === 'user.deleted')
          await purgeConfirmedAccount(db, subject.data);
        else await ensureUser(db, subject.data);
      }
    }
    return context.body(null, 204);
  });

  // The daily-reminder schedule in scripts/build-vercel.mjs calls this path.
  app.post('/api/reminders/send', async (context) => {
    const {
      CRON_SECRET: secret,
      VAPID_PUBLIC_KEY: publicKey,
      VAPID_PRIVATE_KEY: privateKey,
    } = context.env;
    if (!probeAuthorized(context.req.header('authorization') ?? null, secret))
      return context.json(
        errorBody(
          'UNAUTHORIZED',
          'This path is for scheduled runs.',
          context.get('requestId'),
        ),
        401,
      );
    const connection = database(
      validateServerEnvironment(context.env).databaseUrl,
    );
    // The same schedule clears flashcard answers from past weeks. A problem
    // there must not stop the reminders.
    try {
      const cleared = await clearPastAnswers(connection, dependencies.clock);
      if (cleared)
        console.info(JSON.stringify({ code: 'PAST_ANSWERS_CLEARED', cleared }));
    } catch {
      console.error(JSON.stringify({ code: 'PAST_ANSWERS_NOT_CLEARED' }));
    }
    if (!publicKey || !privateKey)
      return context.json({ status: 'unavailable' }, 503);
    const counts = await sendDueReminders(
      connection,
      createPushSender({ publicKey, privateKey }),
      dependencies.clock,
    );
    console.info(JSON.stringify({ code: 'DAILY_REMINDERS_SENT', ...counts }));
    return context.json(counts);
  });

  app.all('/api/trpc/*', async (context) => {
    const environment = validateServerEnvironment(context.env);
    const subject = await authenticate(context.req.raw, environment);

    const databasePing =
      dependencies.databasePing ?? createDatabasePing(environment.databaseUrl);
    const requestId = context.get('requestId');
    const response = await fetchRequestHandler({
      allowBatching: false,
      createContext: () => ({
        appEnvironment: environment.appEnvironment,
        database: () => database(environment.databaseUrl),
        databasePing,
        requestId,
        subject,
        // Learners cannot turn reminders on until the server can send them.
        pushPublicKey:
          (context.env.VAPID_PRIVATE_KEY && context.env.VAPID_PUBLIC_KEY) ||
          null,
        clock: dependencies.clock,
        productEvent: (event) => telemetry.product(context.env, event),
      }),
      endpoint: '/api/trpc',
      onError({ error, path }) {
        console.error(
          JSON.stringify({
            code: error.code,
            ...(path && Object.hasOwn(appRouter._def.procedures, path)
              ? { path }
              : {}),
            requestId,
          }),
        );
        if (error.code === 'INTERNAL_SERVER_ERROR') {
          telemetry.error(
            context.env,
            path === 'lesson.getToday'
              ? 'lesson_creation'
              : path === 'diagnostic.database'
                ? 'database_health'
                : 'api',
            requestId,
            error.cause ?? error,
          );
        }
      },
      req: context.req.raw,
      router: appRouter,
    });
    return response;
  });

  app.notFound((context) => {
    const requestId =
      context.get('requestId') || createRequestId().toLowerCase();
    return context.json(
      errorBody(
        'NOT_FOUND',
        'The requested API route was not found.',
        requestId,
      ),
      404,
    );
  });

  app.onError((error, context) => {
    const requestId =
      context.get('requestId') || createRequestId().toLowerCase();
    console.error(
      JSON.stringify({
        code: 'INTERNAL_ERROR',
        method: context.req.method,
        requestId,
      }),
    );
    telemetry.error(
      context.env,
      context.req.path === '/api/webhooks/clerk' ? 'clerk_webhook' : 'api',
      requestId,
      error,
    );
    return context.json(
      errorBody(
        'INTERNAL_ERROR',
        'The request could not be completed.',
        requestId,
      ),
      500,
    );
  });

  return app;
}
