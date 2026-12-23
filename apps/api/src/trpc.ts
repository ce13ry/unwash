import { initTRPC, TRPCError } from '@trpc/server';
import { z } from 'zod';
import type { AppEnvironment } from './environment';

export class DatabaseUnavailableError extends Error {}

export type TrpcContext = {
  appEnvironment: AppEnvironment;
  databasePing: () => Promise<void>;
  requestId: string;
  subject: string | null;
};

function toAppCode(error: { code: string; cause?: unknown }) {
  if (error.cause instanceof DatabaseUnavailableError) {
    return 'DATABASE_UNAVAILABLE' as const;
  }

  switch (error.code) {
    case 'UNAUTHORIZED':
      return 'UNAUTHORIZED' as const;
    case 'NOT_FOUND':
      return 'NOT_FOUND' as const;
    case 'BAD_REQUEST':
    case 'PARSE_ERROR':
      return 'INVALID_REQUEST' as const;
    default:
      return 'INTERNAL_ERROR' as const;
  }
}

const t = initTRPC.context<TrpcContext>().create({
  errorFormatter({ shape, error, ctx }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        appCode: toAppCode(error),
        requestId: ctx?.requestId ?? 'unavailable',
        stack: undefined,
      },
    };
  },
});

const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.subject) throw new TRPCError({ code: 'UNAUTHORIZED' });
  return next({ ctx: { ...ctx, subject: ctx.subject } });
});

export const appRouter = t.router({
  auth: t.router({
    me: protectedProcedure
      .input(z.undefined())
      .query(({ ctx }) => ({ subject: ctx.subject })),
  }),
  diagnostic: t.router({
    database: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.appEnvironment === 'production') {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }

      try {
        await ctx.databasePing();
      } catch (error) {
        throw new TRPCError({
          cause: new DatabaseUnavailableError('Database probe failed.', {
            cause: error,
          }),
          code: 'INTERNAL_SERVER_ERROR',
        });
      }

      return { status: 'ok' as const };
    }),
  }),
});

export type AppRouter = typeof appRouter;
