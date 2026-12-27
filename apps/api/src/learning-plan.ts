import { TRPCError } from '@trpc/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import {
  curriculumReleases,
  diagnosisSessions,
  learningPlans,
  learningProfiles,
  milestonePriorities,
  tracks,
  users,
} from './database/schema';
import type { AppEnvironment } from './environment';
import {
  easiestFirst,
  eligibleMilestones,
  isCompleteRanking,
  maxRankedMilestones,
  readPlanContent,
  targetLevels,
} from './learning-plan-rules';

const command = {
  operationId: z.uuidv7(),
  revision: z.uuidv7().nullable(),
  placementRevision: z.uuidv7(),
};
export const savePlanInput = z.strictObject({
  ...command,
  target: z.int().min(1).max(32767),
  pace: z.int().min(5).max(10),
});
export const rankMilestonesInput = z.strictObject({
  ...command,
  revision: z.uuidv7(),
  ranking: z
    .array(
      z
        .string()
        .max(64)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
    )
    .max(maxRankedMilestones),
});

const activeUser = (id: string) =>
  and(eq(users.id, id), isNull(users.deletedAt));

export async function loadPlan(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
) {
  const [record] = await database
    .select({
      status: users.onboardingStatus,
      preferenceRevision: users.preferenceRevision,
      draftTrackId: users.onboardingTrackId,
      profile: learningProfiles,
      track: tracks.code,
      placement: {
        trackId: diagnosisSessions.trackId,
        releaseId: diagnosisSessions.releaseId,
        revision: diagnosisSessions.revision,
        recommendedLevel: diagnosisSessions.recommendedLevel,
        algorithmVersion: diagnosisSessions.algorithmVersion,
        confirmedAt: diagnosisSessions.confirmedAt,
      },
      plan: learningPlans,
      snapshot: sql<unknown>`jsonb_build_object('levels', ${curriculumReleases.snapshot}->'levels', 'milestones', ${curriculumReleases.snapshot}->'milestones')`,
      ranking: sql<
        string[]
      >`array(select ${milestonePriorities.milestoneId} from ${milestonePriorities} where ${milestonePriorities.userId} = ${users.id} order by ${milestonePriorities.rank})`,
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
      curriculumReleases,
      eq(curriculumReleases.id, diagnosisSessions.releaseId),
    )
    .leftJoin(learningPlans, eq(learningPlans.userId, users.id))
    .where(activeUser(userId));
  if (!record) throw new TRPCError({ code: 'UNAUTHORIZED' });
  const { profile, placement, plan, ranking, track } = record;
  if (
    !profile ||
    profile.startLevelOrdinal === null ||
    !placement?.confirmedAt ||
    profile.startLevelOrdinal !== placement.recommendedLevel ||
    profile.placementAlgorithmVersion !== placement.algorithmVersion ||
    record.status === 'completed' ||
    record.draftTrackId ||
    profile.placementLockedAt ||
    profile.learningStartedAt
  ) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'CONFIRMED_PLACEMENT_REQUIRED',
    });
  }
  const content = track && readPlanContent(record.snapshot, track);
  const start =
    content &&
    content.levels.find(({ ordinal }) => ordinal === profile.startLevelOrdinal);
  if (
    !start ||
    !content ||
    (track !== 'mandarin-simplified' &&
      (track !== 'mandarin-traditional' || environment !== 'local'))
  ) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'PLAN_CONTENT_UNAVAILABLE',
    });
  }
  if (
    plan &&
    (plan.trackId !== profile.trackId ||
      plan.releaseId !== placement.releaseId ||
      profile.targetLevelOrdinal === null ||
      profile.dailyBundleSize === null)
  ) {
    throw new Error('Saved plan does not match the active placement.');
  }
  const targets = targetLevels(content.levels, start);
  const eligible =
    plan && profile.targetLevelOrdinal !== null
      ? eligibleMilestones(
          content.milestones,
          start.ordinal,
          profile.targetLevelOrdinal,
        )
      : [];
  return {
    profile,
    track,
    preferenceRevision: record.preferenceRevision,
    placement,
    plan,
    start,
    targets,
    content,
    eligible,
    ranking: plan?.rankingSaved ? ranking : null,
  };
}

export async function getPlan(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
) {
  const {
    profile,
    track,
    preferenceRevision,
    placement,
    plan,
    start,
    targets,
    eligible,
    ranking,
  } = await loadPlan(database, userId, environment);
  return {
    revision: plan?.revision ?? null,
    preferenceRevision,
    placementRevision: placement.revision,
    track,
    pronunciation: profile.pronunciationSystem,
    start,
    targets,
    // A saved target that is no longer offered must be chosen again.
    target:
      targets.find(
        ({ ordinal }) => plan && ordinal === profile.targetLevelOrdinal,
      )?.ordinal ?? null,
    pace: plan ? profile.dailyBundleSize : null,
    eligible: easiestFirst(eligible).map(({ id, goal }) => ({ id, goal })),
    ranking,
  };
}

export async function writePlan(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
  request: z.infer<typeof savePlanInput> | z.infer<typeof rankMilestonesInput>,
) {
  const { operationId, ...input } = request;
  await applyOperation(database, {
    userId,
    operationId,
    name:
      'ranking' in input
        ? 'onboarding.rank_milestones.v1'
        : 'onboarding.save_plan.v1',
    input,
    parseResult: (value) => z.object({ saved: z.literal(true) }).parse(value),
    async apply(tx) {
      const [active] = await tx
        .select({ id: users.id })
        .from(users)
        .where(activeUser(userId))
        .for('no key update');
      if (!active) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const { placement, plan, start, targets, content, eligible, ranking } =
        await loadPlan(tx, userId, environment);
      if (
        (plan?.revision ?? null) !== input.revision ||
        placement.revision !== input.placementRevision
      ) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'STALE_LEARNING_PLAN',
        });
      }
      const planOwner = eq(learningPlans.userId, userId);
      const priorityOwner = eq(milestonePriorities.userId, userId);
      if ('ranking' in input) {
        if (!plan || !isCompleteRanking(eligible, input.ranking)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'INVALID_MILESTONE_RANKING',
          });
        }
        await tx.delete(milestonePriorities).where(priorityOwner);
        if (input.ranking.length) {
          await tx.insert(milestonePriorities).values(
            input.ranking.map((milestoneId, index) => ({
              userId,
              milestoneId,
              rank: index + 1,
            })),
          );
        }
        await tx
          .update(learningPlans)
          .set({ revision: operationId, rankingSaved: true })
          .where(planOwner);
      } else {
        if (!targets.some(({ ordinal }) => ordinal === input.target)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'INVALID_TARGET_LEVEL',
          });
        }
        const nextEligible = eligibleMilestones(
          content.milestones,
          start.ordinal,
          input.target,
        );
        if (nextEligible.length > maxRankedMilestones) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'PLAN_CONTENT_UNAVAILABLE',
          });
        }
        const rankingSaved =
          ranking !== null && isCompleteRanking(nextEligible, ranking);
        await tx
          .update(learningProfiles)
          .set({
            targetLevelOrdinal: input.target,
            dailyBundleSize: input.pace,
            updatedAt: sql`clock_timestamp()`,
          })
          .where(eq(learningProfiles.userId, userId));
        if (plan && !rankingSaved)
          await tx.delete(milestonePriorities).where(priorityOwner);
        const values = { revision: operationId, rankingSaved };
        await tx
          .insert(learningPlans)
          .values({
            userId,
            trackId: placement.trackId,
            releaseId: placement.releaseId,
            ...values,
          })
          .onConflictDoUpdate({ target: learningPlans.userId, set: values });
      }
      return { saved: true };
    },
  });
  return getPlan(database, userId, environment);
}
