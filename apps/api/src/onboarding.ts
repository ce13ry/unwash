import { TRPCError } from '@trpc/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import {
  activeCurriculumReleases,
  diagnosisSessions,
  learningPlans,
  learningProfiles,
  tracks,
  users,
} from './database/schema';
import type { AppEnvironment } from './environment';
import { isLearningReady } from './onboarding-completion';

const trackCode = z.enum(['mandarin-simplified', 'mandarin-traditional']);
const pronunciation = z.enum(['pinyin', 'zhuyin']);
const command = { operationId: z.uuidv7(), revision: z.uuidv7().nullable() };
export const preferencesInput = z.discriminatedUnion('step', [
  z.strictObject({ ...command, step: z.literal('track'), track: trackCode }),
  z.strictObject({
    ...command,
    step: z.literal('pronunciation'),
    pronunciation,
  }),
]);

function activeUser(userId: string) {
  return and(eq(users.id, userId), isNull(users.deletedAt));
}

async function availableTracks(
  database: NodePgDatabase,
  environment: AppEnvironment,
) {
  const active = await database
    .select({ id: tracks.id, code: tracks.code })
    .from(tracks)
    .innerJoin(
      activeCurriculumReleases,
      eq(tracks.id, activeCurriculumReleases.trackId),
    )
    .orderBy(tracks.code);

  // Traditional has reviewed local fixtures. Launch readiness is still open.
  return active.filter(
    ({ code }) =>
      trackCode.safeParse(code).success &&
      (environment === 'local' || code === 'mandarin-simplified'),
  );
}

export async function getOnboardingState(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
) {
  const [[state], available] = await Promise.all([
    database
      .select({
        status: users.onboardingStatus,
        revision: users.preferenceRevision,
        draftTrackId: users.onboardingTrackId,
        track: tracks.code,
        pronunciation: learningProfiles.pronunciationSystem,
        start: learningProfiles.startLevelOrdinal,
        started: learningProfiles.learningStartedAt,
        locked: learningProfiles.placementLockedAt,
        diagnosisRevision: diagnosisSessions.revision,
      })
      .from(users)
      .leftJoin(learningProfiles, eq(learningProfiles.userId, users.id))
      .leftJoin(
        diagnosisSessions,
        and(
          eq(diagnosisSessions.userId, users.id),
          eq(diagnosisSessions.trackId, learningProfiles.trackId),
        ),
      )
      .leftJoin(
        tracks,
        eq(
          tracks.id,
          sql`coalesce(${users.onboardingTrackId}, ${learningProfiles.trackId})`,
        ),
      )
      .where(activeUser(userId)),
    availableTracks(database, environment),
  ]);
  if (!state) throw new TRPCError({ code: 'UNAUTHORIZED' });
  const trackAvailable = available.some(({ code }) => code === state.track);
  const editable =
    state.status !== 'completed' &&
    state.locked === null &&
    state.started === null;
  const nextStep = isLearningReady(state.status, state.started, state.locked)
    ? 'home'
    : !editable
      ? 'locked'
      : !trackAvailable
        ? 'track'
        : !state.pronunciation || state.draftTrackId
          ? 'pronunciation'
          : state.start !== null
            ? 'plan'
            : state.diagnosisRevision
              ? 'diagnosis'
              : 'placement';

  return {
    revision: state.revision,
    nextStep,
    track: state.track,
    pronunciation: state.pronunciation,
    availableTracks: available.map(({ code }) => code),
  };
}

export async function savePreferences(
  database: NodePgDatabase,
  userId: string,
  environment: AppEnvironment,
  commandInput: z.infer<typeof preferencesInput>,
) {
  const { operationId, ...input } = commandInput;
  await applyOperation(database, {
    userId,
    operationId,
    name: 'onboarding.save_preferences.v1',
    input,
    parseResult: (value) => z.object({ saved: z.literal(true) }).parse(value),
    async apply(tx) {
      // This lock serializes draft changes and deletion without conflicting with
      // the foreign key's key-share lock from another operation receipt.
      const [user] = await tx
        .select()
        .from(users)
        .where(activeUser(userId))
        .for('no key update');
      if (!user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const [profile] = await tx
        .select()
        .from(learningProfiles)
        .where(eq(learningProfiles.userId, userId));
      if (
        user.onboardingStatus === 'completed' ||
        profile?.learningStartedAt ||
        profile?.placementLockedAt
      ) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'PLACEMENT_OR_PROFILE_LOCKED',
        });
      }
      if (user.preferenceRevision !== input.revision) {
        throw new TRPCError({ code: 'CONFLICT', message: 'STALE_PREFERENCES' });
      }

      const available = await availableTracks(tx, environment);
      const track = available.find(({ id, code }) =>
        input.step === 'track'
          ? code === input.track
          : id === (user.onboardingTrackId ?? profile?.trackId),
      );
      if (!track)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'TRACK_UNAVAILABLE',
        });

      const now = sql`clock_timestamp()`;
      if (input.step === 'pronunciation') {
        const changingTrack = profile && profile.trackId !== track.id;
        if (changingTrack)
          await tx
            .delete(learningPlans)
            .where(eq(learningPlans.userId, userId));
        const values = {
          trackId: track.id,
          pronunciationSystem: input.pronunciation,
          updatedAt: now,
        };
        await tx
          .insert(learningProfiles)
          .values({ userId, ...values })
          .onConflictDoUpdate({
            target: learningProfiles.userId,
            set: changingTrack
              ? {
                  ...values,
                  startLevelOrdinal: null,
                  targetLevelOrdinal: null,
                  placementAlgorithmVersion: null,
                  dailyBundleSize: null,
                }
              : values,
          });
      }
      await tx
        .update(users)
        .set({
          onboardingStatus: 'in_progress',
          onboardingTrackId: input.step === 'track' ? track.id : null,
          preferenceRevision: operationId,
          updatedAt: now,
        })
        .where(eq(users.id, userId));
      return { saved: true };
    },
  });
  return getOnboardingState(database, userId, environment);
}
