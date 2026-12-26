import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import { eligibleMilestones, readPlanContent } from './learning-plan-rules';
import type { loadLearningAccount } from './onboarding-completion';

type Account = Awaited<ReturnType<typeof loadLearningAccount>>;

export async function selectQueue(
  database: NodePgDatabase,
  userId: string,
  account: Account,
  lesson?: { id: string; releaseId: string; milestoneOrder: string[] | null },
) {
  const { trackId, startOrdinal, targetOrdinal, profile } = account;
  const {
    rows: [release],
  } = await database.execute<{
    id: string;
    snapshot: { characters?: unknown; milestones?: unknown; levels?: unknown };
  }>(sql`
    select release.id, release.snapshot
    from unwash.curriculum_releases as release
    where release.track_id = ${trackId} and release.id = ${
      lesson
        ? sql`${lesson.releaseId}`
        : sql`(
      select release_id from unwash.active_curriculum_releases where track_id = ${trackId}
    )`
    }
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
    earned: boolean;
  }>(sql`
    select priority.milestone_id, priority.rank, award.milestone_id is not null as earned
    from unwash.user_milestone_priorities as priority
    left join unwash.user_milestone_completions as award
      on award.user_id = priority.user_id and award.milestone_id = priority.milestone_id
    where priority.user_id = ${userId} order by priority.rank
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
  const priorityRows =
    lesson?.milestoneOrder?.map((id, index) => ({
      milestone_id: id,
      rank: index + 1,
      earned: false,
    })) ?? ranking;
  const progress = priorityRows.flatMap(({ milestone_id, rank, earned }) => {
    const milestone = byMilestone.get(milestone_id);
    if (!milestone || !eligible.has(milestone_id)) return [];
    for (const id of milestone.characterIds) {
      if (!priorities.has(id)) priorities.set(id, rank);
    }
    const remaining = earned
      ? 0
      : milestone.characterIds.filter((id) => !learned.has(id)).length;
    return [{ id: milestone.id, goal: milestone.goal, remaining }];
  });
  const priorItems = lesson
    ? await database.execute<{ character_id: string }>(sql`
        select character_id from unwash.lesson_items where lesson_id = ${lesson.id}
      `)
    : null;
  const assignedToday = new Set(
    priorItems?.rows.map(({ character_id }) => character_id),
  );
  const candidates = inRange
    .filter(
      ({ id }) =>
        !assignedToday.has(id) &&
        (!byCharacter.has(id) || byCharacter.get(id)?.state === 'queued'),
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
    milestoneOrder: progress.map(({ id }) => id),
    candidates,
    progress,
    target: inRange.length,
    learned: learned.size,
  };
}
