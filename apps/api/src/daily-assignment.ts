import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { v7 } from 'uuid';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import { isNamedTimezone, readLearningDay } from './learning-day';
import { eligibleMilestones, readPlanContent } from './learning-plan-rules';
import { loadLearningAccount } from './onboarding-completion';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';

export const firstOpenInput = z.strictObject({ operationId: z.uuidv7() });
export const initialTimezoneInput = firstOpenInput.extend({
  timezone: z.string().min(1).max(100),
});

const noLesson = z.enum([
  'timezone_required',
  'sunday',
  'unavailable',
  'empty',
]);
const assignmentReceipt = z.union([
  z.object({ action: noLesson }),
  z.object({ action: z.literal('lesson'), lessonId: z.uuid() }),
]);

type Account = Awaited<ReturnType<typeof loadLearningAccount>>;
type Lesson = {
  id: string;
  localDate: string;
  timezone: string;
  releaseId: string;
  completed: boolean;
};

async function lockLearner(database: NodePgDatabase, userId: string) {
  const { rows } = await database.execute(sql`
    select id from unwash.users where id = ${userId} and deleted_at is null for no key update
  `);
  if (!rows.length) throw new TRPCError({ code: 'UNAUTHORIZED' });
  return loadLearningAccount(database, userId);
}

export async function setInitialTimezone(
  database: NodePgDatabase,
  userId: string,
  { operationId, timezone }: z.infer<typeof initialTimezoneInput>,
) {
  return applyOperation(database, {
    userId,
    operationId,
    name: 'home.set_initial_timezone.v1',
    input: { timezone },
    parseResult: (value) => z.object({ timezone: z.string() }).parse(value),
    async apply(tx) {
      const account = await lockLearner(tx, userId);
      if (account.timezone) return { timezone: account.timezone };
      const { rows } = await tx.execute(sql`
        select name from pg_catalog.pg_timezone_names where lower(name) = lower(${timezone})
      `);
      if (!isNamedTimezone(timezone) || !rows.length) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'INVALID_TIMEZONE',
        });
      }
      await tx.execute(sql`
        update unwash.users set timezone = ${timezone}, updated_at = clock_timestamp()
        where id = ${userId} and timezone is null
      `);
      return { timezone };
    },
  });
}

async function selectQueue(
  database: NodePgDatabase,
  userId: string,
  account: Account,
) {
  const { trackId, startOrdinal, targetOrdinal, profile } = account;
  const {
    rows: [release],
  } = await database.execute<{
    id: string;
    snapshot: { characters?: unknown; milestones?: unknown; levels?: unknown };
  }>(sql`
    select release.id, release.snapshot
    from unwash.active_curriculum_releases as active
    join unwash.curriculum_releases as release
      on release.id = active.release_id and release.track_id = active.track_id
    where active.track_id = ${trackId}
  `);
  if (!release) return null;
  const plan = readPlanContent(release.snapshot, profile.track);
  const characters = releaseFilesSchema.shape.characters.safeParse(
    release.snapshot.characters,
  );
  const milestones = releaseFilesSchema.shape.milestones.safeParse(
    release.snapshot.milestones,
  );
  const levels = z
    .array(z.object({ code: z.string(), ordinal: z.int() }))
    .safeParse(release.snapshot.levels);
  if (
    !plan ||
    !characters.success ||
    !milestones.success ||
    !levels.success ||
    !plan.levels.some(({ ordinal }) => ordinal === startOrdinal) ||
    !plan.levels.some(({ ordinal }) => ordinal === targetOrdinal)
  )
    return null;

  const ordinal = new Map(
    levels.data.map((level) => [level.code, level.ordinal]),
  );
  const inRange = characters.data.filter(({ level }) => {
    const value = ordinal.get(level);
    return (
      value !== undefined && value >= startOrdinal && value <= targetOrdinal
    );
  });
  const { rows: states } = await database.execute<{
    character_id: string;
    state: 'queued' | 'assigned' | 'learned';
    queue_priority: number;
  }>(sql`
    select character_id, state, queue_priority from unwash.user_characters
    where user_id = ${userId} and track_id = ${trackId}
  `);
  const { rows: ranking } = await database.execute<{
    milestone_id: string;
    rank: number;
  }>(sql`
    select milestone_id, rank from unwash.user_milestone_priorities where user_id = ${userId} order by rank
  `);
  const byCharacter = new Map(
    states.map((state) => [state.character_id, state]),
  );
  const learned = new Set(
    inRange
      .filter(({ id }) => byCharacter.get(id)?.state === 'learned')
      .map(({ id }) => id),
  );
  const eligible = new Set(
    eligibleMilestones(plan.milestones, startOrdinal, targetOrdinal).map(
      ({ id }) => id,
    ),
  );
  const byMilestone = new Map(
    milestones.data.map((milestone) => [milestone.id, milestone]),
  );
  const priorities = new Map<string, number>();
  const progress = ranking.flatMap(({ milestone_id, rank }) => {
    const milestone = byMilestone.get(milestone_id);
    if (!milestone || !eligible.has(milestone_id)) return [];
    for (const id of milestone.characterIds) {
      if (!priorities.has(id)) priorities.set(id, rank);
    }
    const remaining = milestone.characterIds.filter(
      (id) => !learned.has(id),
    ).length;
    return [{ id: milestone.id, goal: milestone.goal, remaining }];
  });
  const candidates = inRange
    .filter(
      ({ id }) =>
        !byCharacter.has(id) || byCharacter.get(id)?.state === 'queued',
    )
    .sort(
      (a, b) =>
        (priorities.get(a.id) ?? 101) - (priorities.get(b.id) ?? 101) ||
        (byCharacter.get(b.id)?.queue_priority ?? 0) -
          (byCharacter.get(a.id)?.queue_priority ?? 0) ||
        a.rank - b.rank ||
        (a.id < b.id ? -1 : Number(a.id > b.id)),
    );
  return {
    releaseId: release.id,
    candidates,
    progress,
    target: inRange.length,
    learned: learned.size,
  };
}

async function findLesson(
  database: NodePgDatabase,
  userId: string,
  key: { date: string } | { id: string },
) {
  const {
    rows: [lesson],
  } = await database.execute<Lesson>(sql`
    select id, to_char(local_date, 'YYYY-MM-DD') as "localDate", timezone,
      release_id as "releaseId", completed_at is not null as completed
    from unwash.lesson_instances
    where user_id = ${userId} and ${'date' in key ? sql`local_date = ${key.date}::date` : sql`id = ${key.id}`}
  `);
  return lesson;
}

function getAction(
  day: { weekday: number },
  lesson: Lesson | undefined,
  queue: Awaited<ReturnType<typeof selectQueue>>,
) {
  if (lesson) return lesson.completed ? 'completed' : 'resume';
  if (day.weekday === 7) return 'sunday';
  if (!queue) return 'unavailable';
  return queue.candidates.length ? 'start' : 'empty';
}

export function getDashboard(
  database: NodePgDatabase,
  userId: string,
  clock?: () => Date,
) {
  return database.transaction(
    async (tx) => {
      const account = await loadLearningAccount(tx, userId);
      if (!account.timezone)
        return {
          action: 'timezone_required' as const,
          profile: account.profile,
        };

      const day = await readLearningDay(
        tx,
        account.timezone,
        account.startedAt,
        clock?.(),
      );
      const lesson = await findLesson(tx, userId, { date: day.localDate });
      const queue = await selectQueue(tx, userId, account);
      const activity = await tx.execute<{ date: string }>(sql`
        select to_char(local_date, 'YYYY-MM-DD') as date from unwash.lesson_instances
        where user_id = ${userId} and completed_at is not null
          and local_date between ${day.week[0]!.date}::date and ${day.week[6]!.date}::date
    `);
      const completed = new Set(activity.rows.map(({ date }) => date));
      return {
        action: getAction(day, lesson, queue),
        profile: account.profile,
        timezone: account.timezone,
        localDate: day.localDate,
        serverNow: day.serverNow,
        nextUnlock: day.nextUnlock,
        week: day.week.map(({ date, weekday, scheduled }) => ({
          date,
          weekday,
          current: date === day.localDate,
          state: completed.has(date)
            ? ('completed' as const)
            : weekday === 7
              ? ('review' as const)
              : scheduled && date < day.localDate
                ? ('missed' as const)
                : ('open' as const),
        })),
        progress: queue && {
          learned: queue.learned,
          target: queue.target,
          milestones: queue.progress,
        },
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

export async function getToday(
  database: NodePgDatabase,
  userId: string,
  { operationId }: z.infer<typeof firstOpenInput>,
  clock?: () => Date,
) {
  const receipt = await applyOperation(database, {
    userId,
    operationId,
    name: 'lesson.get_today.v1',
    input: {},
    parseResult: (value) => assignmentReceipt.parse(value),
    async apply(tx): Promise<z.infer<typeof assignmentReceipt>> {
      const account = await lockLearner(tx, userId);
      if (!account.timezone) return { action: 'timezone_required' };
      const day = await readLearningDay(
        tx,
        account.timezone,
        account.startedAt,
        clock?.(),
      );
      const lesson = await findLesson(tx, userId, { date: day.localDate });
      if (lesson) return { action: 'lesson', lessonId: lesson.id };
      if (day.weekday === 7) return { action: 'sunday' };
      const queue = await selectQueue(tx, userId, account);
      if (!queue) return { action: 'unavailable' };
      const items = queue.candidates.slice(0, account.profile.pace);
      if (!items.length) return { action: 'empty' };

      const lessonId = v7();
      await tx.execute(sql`
        insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at)
        values (${lessonId}, ${userId}, ${day.localDate}, ${account.timezone}, ${account.trackId}, ${queue.releaseId}, ${day.serverNow})
      `);
      const assignments = sql.join(
        items.map(
          ({ id }, index) =>
            sql`(${lessonId}::uuid, ${index + 1}::smallint, ${id}::text)`,
        ),
        sql`, `,
      );
      await tx.execute(sql`
        insert into unwash.lesson_items (lesson_id, position, character_id) values ${assignments}
      `);
      await tx.execute(sql`
        insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
        select ${userId}, ${account.trackId}, character_id, 'assigned', 0
        from unwash.lesson_items where lesson_id = ${lessonId}
        on conflict (user_id, track_id, character_id)
        do update set state = excluded.state, queue_priority = 0
      `);
      await tx.execute(sql`
        insert into unwash.learning_events (lesson_id, character_id, kind)
        select lesson_id, character_id, 'character_assigned' from unwash.lesson_items where lesson_id = ${lessonId}
      `);
      return { action: 'lesson', lessonId };
    },
  });
  if (receipt.action !== 'lesson') return receipt;
  const lesson = await findLesson(database, userId, { id: receipt.lessonId });
  if (!lesson)
    throw new Error('Assignment receipt points to a missing lesson.');
  const { rows: items } = await database.execute<{
    characterId: string;
    position: number;
  }>(sql`
    select character_id as "characterId", position from unwash.lesson_items
    where lesson_id = ${lesson.id} order by position
  `);
  return { action: 'lesson' as const, lesson, items };
}
