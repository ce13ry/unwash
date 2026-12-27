import { initTRPC, TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ensureUser, findUser } from './accounts';
import { activityMonthInput, getActivityMonth } from './activity-history';
import { alreadyKnowInput, markAlreadyKnown } from './already-know';
import {
  claimAchievement,
  claimAchievementInput,
  listFinishedMilestones,
} from './claim-milestone';
import {
  completeContextInput,
  completeContextReading,
} from './complete-context';
import {
  firstOpenInput,
  getDashboard,
  getToday,
  initialTimezoneInput,
  setInitialTimezone,
} from './daily-assignment';
import type { getDatabase } from './database/client';
import { OperationError } from './database/idempotency';
import type { AppEnvironment } from './environment';
import type { ProductEvent } from './observability';
import {
  getPlan,
  rankMilestonesInput,
  savePlanInput,
  writePlan,
} from './learning-plan';
import { checkpointInput, moveCheckpoint } from './lesson-checkpoints';
import { getLessonSession, lessonIdInput } from './lesson-session';
import {
  getOnboardingState,
  preferencesInput,
  savePreferences,
} from './onboarding';
import {
  confirmOnboarding,
  confirmOnboardingInput,
  getLearningReadiness,
} from './onboarding-completion';
import {
  getAllDeck,
  listLibrary,
  listLibraryInput,
  sendBackInput,
  sendBackToLearn,
} from './library';
import { getWeekDeck, recordPass, recordPassInput } from './practice';
import {
  disableDevice,
  disableDeviceInput,
  enableDevice,
  enableDeviceInput,
  getDevice,
  getDeviceInput,
  recordOpen,
  reminderTimeInput,
  setReminderTime,
} from './reminders';
import {
  completeReview,
  completeReviewInput,
  getReport,
  openReview,
  openReviewInput,
  reportInput,
} from './weekly';
import {
  bundleSizeInput,
  getSettings,
  reorderMilestones,
  reorderSettingsInput,
  updateBundleSize,
  updateTimezone,
  updateTimezoneInput,
} from './settings';
import {
  confirmPlacementInput,
  getDiagnosis,
  saveDiagnosisInput,
  writeDiagnosis,
} from './placement';

export class DatabaseUnavailableError extends Error {}

export type TrpcContext = {
  appEnvironment: AppEnvironment;
  database: () => ReturnType<typeof getDatabase>;
  databasePing: () => Promise<void>;
  requestId: string;
  subject: string | null;
  pushPublicKey: string | null;
  /** Fixes the time in browser fixtures. Real requests use the database clock. */
  clock?: (() => Date) | undefined;
  productEvent?: (event: ProductEvent) => void;
};

function toAppCode(error: { code: string; cause?: unknown }) {
  if (error.cause instanceof DatabaseUnavailableError) {
    return 'DATABASE_UNAVAILABLE' as const;
  }
  if (error.cause instanceof OperationError) return error.cause.code;

  switch (error.code) {
    case 'UNAUTHORIZED':
      return 'UNAUTHORIZED' as const;
    case 'NOT_FOUND':
      return 'NOT_FOUND' as const;
    case 'CONFLICT':
      return 'CONFLICT' as const;
    case 'TOO_MANY_REQUESTS':
      return 'TOO_MANY_REQUESTS' as const;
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
      message:
        error.code === 'INTERNAL_SERVER_ERROR'
          ? 'The request could not be completed.'
          : shape.message,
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

const productProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const database = ctx.database();
  const userId = await ensureUser(database, ctx.subject);
  if (!userId) throw new TRPCError({ code: 'UNAUTHORIZED' });
  return next({ ctx: { database, userId } });
});

const learningProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const database = ctx.database();
  const user = await findUser(database, ctx.subject);
  if (user?.deletedAt) throw new TRPCError({ code: 'UNAUTHORIZED' });
  if (!user)
    throw new TRPCError({ code: 'CONFLICT', message: 'ONBOARDING_REQUIRED' });
  return next({ ctx: { database, userId: user.id, clock: ctx.clock } });
});

async function handleOperation<T>(promise: Promise<T>) {
  try {
    return await promise;
  } catch (error) {
    if (!(error instanceof OperationError)) throw error;
    throw new TRPCError({
      cause: error,
      code: error.code === 'OPERATION_ID_CONFLICT' ? 'CONFLICT' : 'BAD_REQUEST',
    });
  }
}

export const appRouter = t.router({
  onboarding: t.router({
    getState: productProcedure.query(({ ctx }) =>
      getOnboardingState(ctx.database, ctx.userId, ctx.appEnvironment),
    ),
    savePreferences: productProcedure
      .input(preferencesInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          savePreferences(ctx.database, ctx.userId, ctx.appEnvironment, input),
        ),
      ),
    getDiagnosis: productProcedure.query(({ ctx }) =>
      getDiagnosis(ctx.database, ctx.userId, ctx.appEnvironment),
    ),
    saveDiagnosisAnswer: productProcedure
      .input(saveDiagnosisInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          writeDiagnosis(ctx.database, ctx.userId, ctx.appEnvironment, input),
        ),
      ),
    confirmPlacement: productProcedure
      .input(confirmPlacementInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          writeDiagnosis(ctx.database, ctx.userId, ctx.appEnvironment, input),
        ),
      ),
    getPlan: productProcedure.query(({ ctx }) =>
      getPlan(ctx.database, ctx.userId, ctx.appEnvironment),
    ),
    savePlan: productProcedure
      .input(savePlanInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          writePlan(ctx.database, ctx.userId, ctx.appEnvironment, input),
        ),
      ),
    rankMilestones: productProcedure
      .input(rankMilestonesInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          writePlan(ctx.database, ctx.userId, ctx.appEnvironment, input),
        ),
      ),
    confirmOnboarding: productProcedure
      .input(confirmOnboardingInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          confirmOnboarding(
            ctx.database,
            ctx.userId,
            ctx.appEnvironment,
            input,
            ctx.clock,
            () => ctx.productEvent?.('onboarding_completed'),
          ),
        ),
      ),
  }),
  home: t.router({
    getReadiness: productProcedure.query(({ ctx }) =>
      getLearningReadiness(ctx.database, ctx.userId),
    ),
    getDashboard: learningProcedure.query(async ({ ctx }) => {
      const dashboard = await getDashboard(ctx.database, ctx.userId, ctx.clock);
      await recordOpen(ctx.database, ctx.userId, ctx.clock);
      return dashboard;
    }),
    getActivityMonth: learningProcedure
      .input(activityMonthInput)
      .query(({ ctx, input }) =>
        getActivityMonth(ctx.database, ctx.userId, input, ctx.clock),
      ),
    setInitialTimezone: learningProcedure
      .input(initialTimezoneInput)
      .mutation(({ ctx, input }) =>
        handleOperation(setInitialTimezone(ctx.database, ctx.userId, input)),
      ),
  }),
  lesson: t.router({
    claimAchievement: learningProcedure
      .input(claimAchievementInput)
      .mutation(({ ctx, input }) =>
        handleOperation(claimAchievement(ctx.database, ctx.userId, input)),
      ),
    completeContextReading: learningProcedure
      .input(completeContextInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          completeContextReading(
            ctx.database,
            ctx.userId,
            input,
            ctx.clock,
            () => ctx.productEvent?.('lesson_completed'),
          ),
        ),
      ),
    markAlreadyKnown: learningProcedure
      .input(alreadyKnowInput)
      .mutation(({ ctx, input }) =>
        handleOperation(markAlreadyKnown(ctx.database, ctx.userId, input)),
      ),
    getSession: learningProcedure
      .input(lessonIdInput)
      .query(({ ctx, input }) =>
        getLessonSession(ctx.database, ctx.userId, input.lessonId),
      ),
    moveCheckpoint: learningProcedure
      .input(checkpointInput)
      .mutation(({ ctx, input }) =>
        handleOperation(moveCheckpoint(ctx.database, ctx.userId, input)),
      ),
    getToday: learningProcedure
      .input(firstOpenInput)
      .mutation(({ ctx, input }) =>
        handleOperation(getToday(ctx.database, ctx.userId, input, ctx.clock)),
      ),
  }),
  library: t.router({
    listFinishedMilestones: learningProcedure.query(({ ctx }) =>
      listFinishedMilestones(ctx.database, ctx.userId),
    ),
    listCharacters: learningProcedure
      .input(listLibraryInput)
      .query(({ ctx, input }) => listLibrary(ctx.database, ctx.userId, input)),
    sendBackToLearn: learningProcedure
      .input(sendBackInput)
      .mutation(({ ctx, input }) =>
        handleOperation(sendBackToLearn(ctx.database, ctx.userId, input)),
      ),
  }),
  practice: t.router({
    getAllDeck: learningProcedure.query(({ ctx }) =>
      getAllDeck(ctx.database, ctx.userId),
    ),
    getWeekDeck: learningProcedure.query(({ ctx }) =>
      getWeekDeck(ctx.database, ctx.userId, ctx.clock),
    ),
    recordPass: learningProcedure
      .input(recordPassInput)
      .mutation(({ ctx, input }) =>
        handleOperation(recordPass(ctx.database, ctx.userId, input, ctx.clock)),
      ),
  }),
  weekly: t.router({
    getReport: learningProcedure
      .input(reportInput)
      .query(({ ctx, input }) =>
        getReport(ctx.database, ctx.userId, input.week),
      ),
    openReview: learningProcedure
      .input(openReviewInput)
      .mutation(({ ctx }) => openReview(ctx.database, ctx.userId, ctx.clock)),
    completeReview: learningProcedure
      .input(completeReviewInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          completeReview(ctx.database, ctx.userId, input, ctx.clock, () =>
            ctx.productEvent?.('weekly_review_completed'),
          ),
        ),
      ),
  }),
  settings: t.router({
    get: learningProcedure.query(({ ctx }) =>
      getSettings(ctx.database, ctx.userId, ctx.clock),
    ),
    updateBundleSize: learningProcedure
      .input(bundleSizeInput)
      .mutation(({ ctx, input }) =>
        handleOperation(updateBundleSize(ctx.database, ctx.userId, input)),
      ),
    reorderMilestones: learningProcedure
      .input(reorderSettingsInput)
      .mutation(({ ctx, input }) =>
        handleOperation(reorderMilestones(ctx.database, ctx.userId, input)),
      ),
    updateTimezone: learningProcedure
      .input(updateTimezoneInput)
      .mutation(({ ctx, input }) =>
        handleOperation(
          updateTimezone(ctx.database, ctx.userId, input, ctx.clock),
        ),
      ),
  }),
  reminders: t.router({
    // A mutation, so the device's push address never appears in a URL.
    getDevice: learningProcedure
      .input(getDeviceInput)
      .mutation(({ ctx, input }) =>
        getDevice(ctx.database, ctx.userId, input, ctx.pushPublicKey),
      ),
    enable: learningProcedure
      .input(enableDeviceInput)
      .mutation(({ ctx, input }) =>
        enableDevice(ctx.database, ctx.userId, input, ctx.clock),
      ),
    setTime: learningProcedure
      .input(reminderTimeInput)
      .mutation(({ ctx, input }) =>
        setReminderTime(ctx.database, ctx.userId, input, ctx.clock),
      ),
    disable: learningProcedure
      .input(disableDeviceInput)
      .mutation(({ ctx, input }) =>
        disableDevice(ctx.database, ctx.userId, input),
      ),
  }),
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
