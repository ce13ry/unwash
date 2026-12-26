import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { verifyWebhook } from '@clerk/backend/webhooks';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { ensureUser, tombstoneUser } from './accounts';
import type { AuthVerifier } from './auth';
import { verifyClerkRequest } from './auth';
import { createDatabasePing, getDatabase } from './database/client';
import { validateServerEnvironment, type ServerBindings } from './environment';
import { appRouter } from './trpc';

type Variables = { requestId: string };

type AppDependencies = {
  createRequestId?: () => string;
  databasePing?: () => Promise<void>;
  verifyAuth?: AuthVerifier;
  database?: typeof getDatabase;
  clock?: () => Date;
};

type ErrorCode = 'INTERNAL_ERROR' | 'NOT_FOUND' | 'INVALID_REQUEST';
const webhookSubject = z.string().min(1).max(255).regex(/^\S+$/u);

function errorBody(code: ErrorCode, message: string, requestId: string) {
  return { error: { code, message, requestId } };
}

export function createApp(dependencies: AppDependencies = {}) {
  const app = new Hono<{ Bindings: ServerBindings; Variables: Variables }>();
  const createRequestId =
    dependencies.createRequestId ?? (() => crypto.randomUUID());
  const verifyAuth = dependencies.verifyAuth ?? verifyClerkRequest;
  const database = dependencies.database ?? getDatabase;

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
    await next();
    context.res.headers.set('x-request-id', requestId);
  };

  app.use('/api', requestIdMiddleware);
  app.use('/api/*', requestIdMiddleware);

  app.get('/api/health', (context) => {
    validateServerEnvironment(context.env);
    return context.json({ status: 'ok' as const });
  });

  app.post(
    '/api/webhooks/clerk',
    bodyLimit({ maxSize: 1024 * 1024 }),
    async (context) => {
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
          const db = database(
            validateServerEnvironment(context.env).databaseUrl,
          );
          if (event.type === 'user.deleted')
            await tombstoneUser(db, subject.data);
          else await ensureUser(db, subject.data);
        }
      }
      return context.body(null, 204);
    },
  );

  app.all('/api/trpc/*', async (context) => {
    const environment = validateServerEnvironment(context.env);
    let subject: string | null = null;

    try {
      subject =
        (await verifyAuth(context.req.raw, environment))?.subject ?? null;
    } catch {
      subject = null;
    }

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
        clock: dependencies.clock,
      }),
      endpoint: '/api/trpc',
      onError({ error, path }) {
        console.error(
          JSON.stringify({
            code: error.code,
            path,
            requestId,
          }),
        );
      },
      req: context.req.raw,
      router: appRouter,
    });
    response.headers.set('x-request-id', requestId);
    response.headers.set('cache-control', 'no-store');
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
        path: context.req.path,
        requestId,
      }),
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
