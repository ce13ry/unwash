import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { Hono } from 'hono';
import type { MiddlewareHandler } from 'hono';
import type { AuthVerifier } from './auth';
import { verifyClerkRequest } from './auth';
import { createDatabasePing } from './database/client';
import { validateServerEnvironment, type WorkerBindings } from './environment';
import { appRouter } from './trpc';

type Variables = { requestId: string };

type AppDependencies = {
  createRequestId?: () => string;
  databasePing?: () => Promise<void>;
  verifyAuth?: AuthVerifier;
};

type ErrorCode = 'INTERNAL_ERROR' | 'NOT_FOUND';

function errorBody(code: ErrorCode, message: string, requestId: string) {
  return { error: { code, message, requestId } };
}

export function createApp(dependencies: AppDependencies = {}) {
  const app = new Hono<{ Bindings: WorkerBindings; Variables: Variables }>();
  const createRequestId =
    dependencies.createRequestId ?? (() => crypto.randomUUID());
  const verifyAuth = dependencies.verifyAuth ?? verifyClerkRequest;

  const requestIdMiddleware: MiddlewareHandler<{
    Bindings: WorkerBindings;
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
        databasePing,
        requestId,
        subject,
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
