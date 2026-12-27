import { TRPCError } from '@trpc/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import {
  activeCurriculumReleases,
  curriculumReleases,
  diagnosisSessions,
  learningPlans,
  learningProfiles,
  tracks,
  users,
} from './database/schema';
import type { AppEnvironment } from './environment';
import {
  acceptsAnswer,
  algorithmVersion,
  readPlacementContent,
  placementProgress,
} from './placement-rubric';
import { placementSnapshot } from './release-snapshot';

const command = {
  operationId: z.uuidv7(),
  revision: z.uuidv7().nullable(),
  preferenceRevision: z.uuidv7().nullable(),
  releaseId: z.uuid(),
};
export const saveDiagnosisInput = z.strictObject({
  ...command,
  questionId: z.string().max(64),
  answer: z.union([
    z.string().max(64),
    z
      .array(z.int().min(0).max(1024))
      .max(48)
      .transform((positions) => positions.sort((a, b) => a - b)),
  ]),
});
export const confirmPlacementInput = z
  .strictObject({
    ...command,
    startLevel: z.int().min(1).max(6).optional(),
  })
  .refine(
    ({ revision, startLevel }) => revision !== null || startLevel !== undefined,
    {
      path: ['revision'],
      message: 'Choose a starting level or complete the reading check.',
    },
  );

const activeUser = (userId: string) =>
  and(eq(users.id, userId), isNull(users.deletedAt));

async function loadDiagnosis(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
) {
  const [record] = await database
    .select({
      user: {
        status: users.onboardingStatus,
        draftTrackId: users.onboardingTrackId,
        revision: users.preferenceRevision,
      },
      profile: learningProfiles,
      track: tracks.code,
      session: diagnosisSessions,
      release: {
        id: curriculumReleases.id,
        snapshot: placementSnapshot,
      },
    })
    .from(users)
    .leftJoin(learningProfiles, eq(learningProfiles.userId, users.id))
    .leftJoin(tracks, eq(tracks.id, learningProfiles.trackId))
    .leftJoin(
      diagnosisSessions,
      and(
        eq(diagnosisSessions.userId, users.id),
        eq(diagnosisSessions.trackId, learningProfiles.trackId),
      ),
    )
    .leftJoin(
      activeCurriculumReleases,
      eq(activeCurriculumReleases.trackId, learningProfiles.trackId),
    )
    .leftJoin(
      curriculumReleases,
      eq(
        curriculumReleases.id,
        sql`coalesce(${diagnosisSessions.releaseId}, ${activeCurriculumReleases.releaseId})`,
      ),
    )
    .where(activeUser(userId));

  if (!record) throw new TRPCError({ code: 'UNAUTHORIZED' });
  const { user, profile, session, release, track } = record;
  if (
    !profile ||
    user.draftTrackId ||
    user.status === 'completed' ||
    profile.learningStartedAt ||
    profile.placementLockedAt
  ) {
    throw new TRPCError({ code: 'CONFLICT', message: 'DIAGNOSIS_UNAVAILABLE' });
  }
  const content = readPlacementContent(release?.snapshot);
  if (
    !release ||
    !content ||
    (track !== 'mandarin-simplified' &&
      (track !== 'mandarin-traditional' || environment !== 'local')) ||
    (session &&
      (session.contentVersion !== content.version ||
        session.algorithmVersion !== algorithmVersion))
  ) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'PLACEMENT_CONTENT_UNAVAILABLE',
    });
  }
  return { user, profile, session, release, track, content };
}

export async function getDiagnosis(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
) {
  const { user, profile, session, release, track, content } =
    await loadDiagnosis(database, userId, environment);
  const answers = session?.answers ?? {};
  const progress = placementProgress(content, answers);
  const startLevels = environment === 'local' ? content.startLevels : undefined;
  const confirmedLevel =
    session?.confirmedAt &&
    startLevels?.find(({ ordinal }) => ordinal === profile.startLevelOrdinal);
  const level = confirmedLevel || progress.level;
  return {
    releaseId: release.id,
    preferenceRevision: user.revision,
    revision: session?.revision ?? null,
    track,
    questions: progress.questions,
    ...(content.adaptive && { totalQuestions: progress.total }),
    answers,
    ...(startLevels && { startLevels, canChooseStart: true as const }),
    recommendation: level && {
      ...level,
      atUpperLimit: progress.atUpperLimit && !confirmedLevel,
      confirmed: Boolean(
        session?.confirmedAt &&
        profile.startLevelOrdinal === level.ordinal &&
        profile.placementAlgorithmVersion === algorithmVersion,
      ),
    },
  };
}

export async function writeDiagnosis(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
  request:
    z.infer<typeof saveDiagnosisInput> | z.infer<typeof confirmPlacementInput>,
) {
  const { operationId, ...input } = request;
  const savingAnswer = 'answer' in input;
  const confirmation: Record<string, string | number | null> = {
    revision: input.revision,
    preferenceRevision: input.preferenceRevision,
    releaseId: input.releaseId,
  };
  if (!savingAnswer && input.startLevel !== undefined)
    confirmation.startLevel = input.startLevel;
  await applyOperation(database, {
    userId,
    operationId,
    name: savingAnswer
      ? 'onboarding.save_diagnosis_answer.v1'
      : 'onboarding.confirm_placement.v1',
    input: savingAnswer ? input : confirmation,
    parseResult: (value) => z.object({ saved: z.literal(true) }).parse(value),
    async apply(tx) {
      // Serialize with preference edits, other diagnosis writes, and deletion.
      const [active] = await tx
        .select({ id: users.id })
        .from(users)
        .where(activeUser(userId))
        .for('no key update');
      if (!active) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const { user, profile, session, release, content } = await loadDiagnosis(
        tx,
        userId,
        environment,
      );
      if (
        user.revision !== input.preferenceRevision ||
        (session?.revision ?? null) !== input.revision ||
        release.id !== input.releaseId
      ) {
        throw new TRPCError({ code: 'CONFLICT', message: 'STALE_DIAGNOSIS' });
      }
      // Count this claim and committed diagnosis writes in the last minute. Matching retries use their existing receipt.
      const {
        rows: [limit],
      } = await tx.execute<{ exceeded: boolean }>(sql`
        select count(*) > 30 as exceeded from (
          select 1 from unwash.operation_idempotency where user_id = ${userId}
            and operation_name in ('onboarding.save_diagnosis_answer.v1', 'onboarding.confirm_placement.v1')
            and created_at > clock_timestamp() - interval '1 minute' limit 31
        ) recent
      `);
      if (limit?.exceeded) throw new TRPCError({ code: 'TOO_MANY_REQUESTS' });

      const answers = session?.answers ?? {};
      const whereSession = and(
        eq(diagnosisSessions.userId, userId),
        eq(diagnosisSessions.trackId, profile.trackId),
      );
      const whereProfile = eq(learningProfiles.userId, userId);
      const now = sql`clock_timestamp()`;
      const progress = placementProgress(content, answers);
      if (savingAnswer) {
        const index = progress.questions.findIndex(
          ({ id }) => id === input.questionId,
        );
        const question = progress.questions[index];
        const next = progress.questions.find(
          ({ id }) => !Object.hasOwn(answers, id),
        );
        if (
          !question ||
          (next?.id !== question.id && !Object.hasOwn(answers, question.id)) ||
          !acceptsAnswer(question, input.answer)
        ) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'INVALID_DIAGNOSIS_ANSWER',
          });
        }
        const changed =
          JSON.stringify(answers[question.id]) !== JSON.stringify(input.answer);
        const previous =
          content.adaptive && changed
            ? Object.fromEntries(
                progress.questions
                  .slice(0, index)
                  .map(({ id }) => [id, answers[id]!]),
              )
            : answers;
        const revised = { ...previous, [question.id]: input.answer };
        const values = {
          answers: revised,
          recommendedLevel:
            placementProgress(content, revised).level?.ordinal ?? null,
          revision: operationId,
          confirmedAt: changed ? null : (session?.confirmedAt ?? null),
        };
        if (session) {
          await tx.update(diagnosisSessions).set(values).where(whereSession);
        } else {
          await tx.insert(diagnosisSessions).values({
            ...values,
            userId,
            trackId: profile.trackId,
            releaseId: release.id,
            contentVersion: content.version,
            algorithmVersion,
          });
        }
        if (
          changed &&
          session?.confirmedAt &&
          profile.placementAlgorithmVersion === algorithmVersion &&
          profile.startLevelOrdinal !== null
        ) {
          await tx
            .delete(learningPlans)
            .where(eq(learningPlans.userId, userId));
          await tx
            .update(learningProfiles)
            .set({
              startLevelOrdinal: null,
              targetLevelOrdinal: null,
              dailyBundleSize: null,
              placementAlgorithmVersion: null,
              updatedAt: now,
            })
            .where(whereProfile);
        }
      } else {
        const chosen = input.startLevel;
        if (
          chosen !== undefined &&
          (environment !== 'local' ||
            !content.startLevels?.some(({ ordinal }) => ordinal === chosen))
        )
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'INVALID_START_LEVEL',
          });
        const startLevelOrdinal = chosen ?? progress.level?.ordinal ?? null;
        if (startLevelOrdinal === null || (!session && chosen === undefined))
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'DIAGNOSIS_INCOMPLETE',
          });
        const changingStart = profile.startLevelOrdinal !== startLevelOrdinal;
        if (changingStart && profile.startLevelOrdinal !== null) {
          await tx
            .delete(learningPlans)
            .where(eq(learningPlans.userId, userId));
        }
        await tx
          .update(learningProfiles)
          .set({
            startLevelOrdinal,
            placementAlgorithmVersion: algorithmVersion,
            targetLevelOrdinal: changingStart
              ? null
              : profile.targetLevelOrdinal,
            dailyBundleSize: changingStart ? null : profile.dailyBundleSize,
            updatedAt: now,
          })
          .where(whereProfile);
        const savedPlacement = {
          revision: operationId,
          confirmedAt: session?.confirmedAt ?? now,
          recommendedLevel: startLevelOrdinal,
        };
        if (session) {
          await tx
            .update(diagnosisSessions)
            .set(savedPlacement)
            .where(whereSession);
        } else {
          await tx.insert(diagnosisSessions).values({
            ...savedPlacement,
            answers,
            userId,
            trackId: profile.trackId,
            releaseId: release.id,
            contentVersion: content.version,
            algorithmVersion,
          });
        }
      }
      return { saved: true };
    },
  });
  return getDiagnosis(database, userId, environment);
}
