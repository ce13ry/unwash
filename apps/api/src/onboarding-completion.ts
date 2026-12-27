import { TRPCError } from '@trpc/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import {
  curriculumReleases,
  diagnosisSessions,
  learningProfiles,
  levels,
  tracks,
  users,
} from './database/schema';
import type { AppEnvironment } from './environment';
import { loadPlan } from './learning-plan';
import { isCompleteRanking, knownThrough } from './learning-plan-rules';
import {
  adaptivePlacementVersion,
  testsStartingLevel,
} from './adaptive-placement';
import { placementProgress, readPlacementContent } from './placement-rubric';
import { placementSnapshot } from './release-snapshot';

export const confirmOnboardingInput = z.strictObject({
  operationId: z.uuidv7(),
  revision: z.uuidv7(),
  placementRevision: z.uuidv7(),
  preferenceRevision: z.uuidv7().nullable(),
});

const activeUser = (id: string) =>
  and(eq(users.id, id), isNull(users.deletedAt));
const start = alias(levels, 'start_level');
const target = alias(levels, 'target_level');

export function isLearningReady(
  status: string,
  started: Date | null,
  locked: Date | null,
) {
  return status === 'completed' && started !== null && locked !== null;
}

export async function loadLearningAccount(
  database: NodePgDatabase,
  userId: string,
) {
  const [record] = await database
    .select({
      status: users.onboardingStatus,
      started: learningProfiles.learningStartedAt,
      locked: learningProfiles.placementLockedAt,
      track: tracks.code,
      pronunciation: learningProfiles.pronunciationSystem,
      start: start.label,
      target: target.label,
      pace: learningProfiles.dailyBundleSize,
      timezone: users.timezone,
      trackId: learningProfiles.trackId,
      startOrdinal: learningProfiles.startLevelOrdinal,
      targetOrdinal: learningProfiles.targetLevelOrdinal,
      placementVersion: diagnosisSessions.contentVersion,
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
      start,
      and(
        eq(start.trackId, learningProfiles.trackId),
        eq(start.ordinal, learningProfiles.startLevelOrdinal),
      ),
    )
    .leftJoin(
      target,
      and(
        eq(target.trackId, learningProfiles.trackId),
        eq(target.ordinal, learningProfiles.targetLevelOrdinal),
      ),
    )
    .where(activeUser(userId));
  if (!record) throw new TRPCError({ code: 'UNAUTHORIZED' });
  if (
    !isLearningReady(record.status, record.started, record.locked) ||
    !record.pronunciation ||
    !record.start ||
    !record.target ||
    !record.pace ||
    !record.trackId ||
    !record.startOrdinal ||
    !record.targetOrdinal ||
    (record.track !== 'mandarin-simplified' &&
      record.track !== 'mandarin-traditional')
  ) {
    throw new TRPCError({ code: 'CONFLICT', message: 'ONBOARDING_REQUIRED' });
  }
  const {
    track,
    pronunciation,
    start: startLabel,
    target: targetLabel,
    pace,
    trackId,
    startOrdinal,
    targetOrdinal,
    timezone,
  } = record;
  return {
    profile: {
      track,
      pronunciation,
      start: startLabel,
      target: targetLabel,
      pace,
    },
    trackId,
    startOrdinal,
    targetOrdinal,
    knownOrdinal: knownThrough(
      startOrdinal,
      targetOrdinal,
      testsStartingLevel(record.placementVersion),
    ),
    timezone,
    startedAt: record.started!,
  };
}

export async function getLearningReadiness(
  database: NodePgDatabase,
  userId: string,
) {
  return (await loadLearningAccount(database, userId)).profile;
}

export async function lockLearningAccount(
  database: NodePgDatabase,
  userId: string,
) {
  const [user] = await database
    .select({ id: users.id })
    .from(users)
    .where(activeUser(userId))
    .for('no key update');
  if (!user) throw new TRPCError({ code: 'UNAUTHORIZED' });
  return loadLearningAccount(database, userId);
}

/** Queues characters from known levels that the learner missed in placement. */
async function queueMissedCharacters(
  database: NodePgDatabase,
  userId: string,
  {
    trackId,
    startOrdinal,
    targetOrdinal,
  }: {
    trackId: string;
    startOrdinal: number;
    targetOrdinal: number;
  },
) {
  const [session] = await database
    .select({
      answers: diagnosisSessions.answers,
      snapshot: placementSnapshot,
    })
    .from(diagnosisSessions)
    .innerJoin(
      curriculumReleases,
      eq(curriculumReleases.id, diagnosisSessions.releaseId),
    )
    .where(
      and(
        eq(diagnosisSessions.userId, userId),
        eq(diagnosisSessions.trackId, trackId),
        eq(diagnosisSessions.contentVersion, adaptivePlacementVersion),
      ),
    );
  const content = session && readPlacementContent(session.snapshot);
  if (!content) return;
  const known = knownThrough(startOrdinal, targetOrdinal, true);
  const progress = placementProgress(content, session.answers);
  const missed = [...progress.missed].flatMap(([id, ordinal]) =>
    ordinal <= known ? [id] : [],
  );
  await database.execute(sql`
    insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
    select ${userId}, ${trackId}, id, 'queued', 1
    from jsonb_array_elements_text(${JSON.stringify(missed)}::jsonb) as id
    on conflict (user_id, track_id, character_id) do nothing
  `);
}

export async function confirmOnboarding(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
  request: z.infer<typeof confirmOnboardingInput>,
  clock?: () => Date,
  afterCompletion?: () => void,
) {
  const { operationId, ...input } = request;
  let completedNow = false;
  return applyOperation(
    database,
    {
      userId,
      operationId,
      name: 'onboarding.confirm_onboarding.v1',
      input,
      parseResult: (value) =>
        z.object({ completed: z.literal(true) }).parse(value),
      async apply(tx) {
        // Preference, diagnosis, ranking, and deletion writes use this same row lock.
        const [user] = await tx
          .select({ status: users.onboardingStatus })
          .from(users)
          .where(activeUser(userId))
          .for('no key update');
        if (!user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        if (user.status === 'completed') {
          await getLearningReadiness(tx, userId);
          return { completed: true };
        }
        const {
          plan,
          placement,
          preferenceRevision,
          profile,
          targets,
          eligible,
          ranking,
        } = await loadPlan(tx, userId, environment);
        if (
          user.status !== 'in_progress' ||
          !plan ||
          !ranking ||
          !isCompleteRanking(eligible, ranking) ||
          !targets.some(
            ({ ordinal }) => ordinal === profile.targetLevelOrdinal,
          ) ||
          profile.dailyBundleSize === null ||
          profile.dailyBundleSize < 5 ||
          profile.dailyBundleSize > 10
        ) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'ONBOARDING_INCOMPLETE',
          });
        }
        if (
          plan.revision !== input.revision ||
          placement.revision !== input.placementRevision ||
          preferenceRevision !== input.preferenceRevision
        ) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'STALE_ONBOARDING_REVIEW',
          });
        }
        const now = clock
          ? sql`${clock().toISOString()}::timestamptz`
          : sql`statement_timestamp()`;
        await queueMissedCharacters(tx, userId, {
          trackId: placement.trackId,
          startOrdinal: profile.startLevelOrdinal!,
          targetOrdinal: profile.targetLevelOrdinal!,
        });
        await tx
          .update(learningProfiles)
          .set({
            learningStartedAt: now,
            placementLockedAt: now,
            updatedAt: now,
          })
          .where(eq(learningProfiles.userId, userId));
        await tx
          .update(users)
          .set({ onboardingStatus: 'completed', updatedAt: now })
          .where(activeUser(userId));
        completedNow = true;
        return { completed: true };
      },
    },
    () => {
      if (completedNow) afterCompletion?.();
    },
  );
}
