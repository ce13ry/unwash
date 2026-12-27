import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import {
  canonicalTimezone,
  dateBoundary,
  readLearningDay,
  readTimezonePeriod,
  validateTimezone,
} from './learning-day';
import {
  eligibleMilestones,
  isCompleteRanking,
  maxRankedMilestones,
  readPlanContent,
} from './learning-plan-rules';
import {
  loadLearningAccount,
  lockLearningAccount,
} from './onboarding-completion';
import { loadSnapshot } from './release-snapshot';

const operation = z.strictObject({ operationId: z.uuidv7() });
const pace = z.int().min(5).max(10);
const ranking = z
  .array(
    z
      .string()
      .max(64)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  )
  .max(maxRankedMilestones);
export const bundleSizeInput = operation.extend({ pace });
export const reorderSettingsInput = operation.extend({
  releaseId: z.uuid(),
  ranking,
});
export const updateTimezoneInput = operation.extend({
  timezone: z.string().min(1).max(100),
});

type Account = Awaited<ReturnType<typeof loadLearningAccount>>;
type TimezonePeriod = Awaited<ReturnType<typeof readTimezonePeriod>>;
const timezoneReceipt = z.object({
  timezone: z.string().nullable(),
  pending: z
    .object({
      timezone: z.string(),
      effectiveAt: z.iso.datetime({ precision: 3 }),
    })
    .nullable(),
});

function timezoneSettings(period: TimezonePeriod | null) {
  const pending = period?.pending;
  return {
    timezone: period?.timezone ?? null,
    pending: pending
      ? {
          timezone: pending.timezone,
          effectiveAt: pending.effectiveAt.toISOString(),
        }
      : null,
  };
}

async function loadMilestones(
  database: NodePgDatabase,
  userId: string,
  account: Account,
) {
  const {
    rows: [release],
  } = await database.execute<{
    id: string;
    ranking: string[];
  }>(sql`
    select release.id, array(
      select milestone_id from unwash.user_milestone_priorities
      where user_id = ${userId} order by rank
    ) as ranking
    from unwash.active_curriculum_releases active
    join unwash.curriculum_releases release on release.id = active.release_id
    where active.track_id = ${account.trackId}
  `);
  if (!release) return null;
  const plan = readPlanContent(
    await loadSnapshot(database, release.id),
    account.profile.track,
  );
  if (
    !plan ||
    !plan.levels.some(({ ordinal }) => ordinal === account.startOrdinal) ||
    !plan.levels.some(({ ordinal }) => ordinal === account.targetOrdinal)
  )
    return null;
  const eligible = eligibleMilestones(
    plan.milestones,
    account.startOrdinal,
    account.targetOrdinal,
  );
  if (eligible.length > maxRankedMilestones) return null;
  const byId = new Map(eligible.map(({ id, goal }) => [id, { id, goal }]));
  const order = new Set([...release.ranking, ...[...byId.keys()].sort()]);
  return {
    releaseId: release.id,
    hasNewMilestones: eligible.some(({ id }) => !release.ranking.includes(id)),
    milestones: [...order].flatMap((id) => {
      const milestone = byId.get(id);
      return milestone ? [milestone] : [];
    }),
  };
}

export function getSettings(
  database: NodePgDatabase,
  userId: string,
  clock?: () => Date,
) {
  return database.transaction(
    async (tx) => {
      const account = await loadLearningAccount(tx, userId);
      const period = account.timezone
        ? await readTimezonePeriod(tx, userId, account.timezone, clock?.())
        : null;
      return {
        pace: account.profile.pace,
        ranking: await loadMilestones(tx, userId, account),
        ...timezoneSettings(period),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

export function updateBundleSize(
  database: NodePgDatabase,
  userId: string,
  { operationId, pace: size }: z.infer<typeof bundleSizeInput>,
) {
  return applyOperation(database, {
    userId,
    operationId,
    name: 'settings.update_bundle_size.v1',
    input: { pace: size },
    parseResult: (value) => z.object({ pace }).parse(value),
    async apply(tx) {
      await lockLearningAccount(tx, userId);
      await tx.execute(sql`
        update unwash.learning_profiles set daily_bundle_size = ${size}, updated_at = clock_timestamp()
        where user_id = ${userId}
      `);
      return { pace: size };
    },
  });
}

export function reorderMilestones(
  database: NodePgDatabase,
  userId: string,
  { operationId, ...input }: z.infer<typeof reorderSettingsInput>,
) {
  return applyOperation(database, {
    userId,
    operationId,
    name: 'settings.reorder_milestones.v1',
    input,
    parseResult: (value) =>
      reorderSettingsInput.omit({ operationId: true }).parse(value),
    async apply(tx) {
      const account = await lockLearningAccount(tx, userId);
      const current = await loadMilestones(tx, userId, account);
      if (current?.releaseId !== input.releaseId)
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'STALE_MILESTONE_RELEASE',
        });
      if (!isCompleteRanking(current.milestones, input.ranking))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'INVALID_MILESTONE_RANKING',
        });
      // A pre-upgrade server can assign lessons between migration and rollout.
      await tx.execute(sql`
        update unwash.lesson_instances set milestone_order = array(
          select milestone_id from unwash.user_milestone_priorities
          where user_id = ${userId} order by rank
        )
        where user_id = ${userId} and completed_at is null and milestone_order is null
      `);
      await tx.execute(
        sql`delete from unwash.user_milestone_priorities where user_id = ${userId}`,
      );
      if (input.ranking.length) {
        const values = input.ranking.map(
          (id, index) => sql`(${userId}::uuid, ${id}, ${index + 1})`,
        );
        await tx.execute(sql`
          insert into unwash.user_milestone_priorities (user_id, milestone_id, rank)
          values ${sql.join(values, sql`, `)}
        `);
      }
      return input;
    },
  });
}

export function updateTimezone(
  database: NodePgDatabase,
  userId: string,
  { operationId, timezone }: z.infer<typeof updateTimezoneInput>,
  clock?: () => Date,
) {
  return applyOperation(database, {
    userId,
    operationId,
    name: 'settings.update_timezone.v1',
    input: { timezone },
    parseResult: (value) => timezoneReceipt.parse(value),
    async apply(tx) {
      const account = await lockLearningAccount(tx, userId);
      if (!account.timezone)
        throw new TRPCError({ code: 'CONFLICT', message: 'TIMEZONE_REQUIRED' });
      const destination = await validateTimezone(tx, timezone);
      const period = await readTimezonePeriod(
        tx,
        userId,
        account.timezone,
        clock?.(),
      );
      if (period.pending) {
        if (canonicalTimezone(period.pending.timezone) === destination)
          return timezoneSettings(period);
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'TIMEZONE_CHANGE_PENDING',
        });
      }
      if (canonicalTimezone(period.timezone) === destination)
        return timezoneSettings(period);
      if (
        period.effective &&
        period.now.getTime() - period.effective.savedAt.getTime() < 86_400_000
      )
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: 'TIMEZONE_CHANGE_RATE_LIMITED',
        });
      const day = await readLearningDay(
        tx,
        period.timezone,
        account.startedAt,
        period.now,
      );
      const {
        rows: [change],
      } = await tx.execute<{ effectiveAt: Date }>(sql`
        with cutover as (
          select greatest(${day.nextUnlock}::timestamptz,
            ${dateBoundary(sql`(${day.localDate}::date + 1)::timestamp`, destination)}
          ) as at
        )
        insert into unwash.learning_timezone_changes
          (user_id, id, timezone, saved_at, effective_at, prior_date, next_date)
        select ${userId}, ${operationId}, ${destination}, ${period.now.toISOString()},
          at, ${day.localDate}, (at at time zone ${destination})::date from cutover
        returning effective_at as "effectiveAt"
      `);
      return {
        timezone: period.timezone,
        pending: {
          timezone: destination,
          effectiveAt: new Date(change!.effectiveAt).toISOString(),
        },
      };
    },
  });
}
