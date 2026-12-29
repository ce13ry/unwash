import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import {
  compareTeachingOrder,
  eligibleMilestones,
  isCoreCharacter,
  milestoneRank,
  readPlanContent,
} from './learning-plan-rules';
import { chooseMixedLesson } from './lesson-characters';
import type { loadLearningAccount } from './onboarding-completion';
import { loadSentences, loadSnapshot } from './release-snapshot';

type Account = Awaited<ReturnType<typeof loadLearningAccount>>;

export async function selectQueue(
  database: NodePgDatabase,
  userId: string,
  account: Account,
  lesson?: { id: string; releaseId: string; milestoneOrder: string[] | null },
) {
  const { trackId, startOrdinal, targetOrdinal, knownOrdinal, profile } =
    account;
  const {
    rows: [release],
  } = await database.execute<{ id: string }>(sql`
    select release.id
    from unwash.curriculum_releases as release
    where release.track_id = ${trackId} and release.id = ${
      lesson
        ? sql`${lesson.releaseId}`
        : sql`(
      select release_id from unwash.active_curriculum_releases where track_id = ${trackId}
    )`
    }
  `);
  const snapshot = release && (await loadSnapshot(database, release.id));
  if (!snapshot) return null;
  const plan = readPlanContent(snapshot, profile.track);
  const characters = releaseFilesSchema.shape.characters.safeParse(
    snapshot.characters,
  );
  const milestones = releaseFilesSchema.shape.milestones.safeParse(
    snapshot.milestones,
  );
  const levels = z
    .array(z.object({ code: z.string(), ordinal: z.int() }))
    .safeParse(snapshot.levels);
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
  const { rows: states } = await database.execute<{
    character_id: string;
    state: 'queued' | 'assigned' | 'learned';
    queue_priority: number;
  }>(sql`
    select character_id, state, queue_priority from unwash.user_characters
    where user_id = ${userId} and track_id = ${trackId}
  `);
  const byCharacter = new Map(
    states.map((state) => [state.character_id, state]),
  );
  const isKnown = (level: string) => ordinal.get(level)! <= knownOrdinal;
  // A character from a known level joins the plan once the learner misses it.
  const inRange = characters.data.filter(({ id, level }) => {
    const value = ordinal.get(level);
    return (
      value !== undefined &&
      value <= targetOrdinal &&
      (value > knownOrdinal || byCharacter.has(id))
    );
  });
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
  const learned = new Set(
    inRange
      .filter(({ id }) => byCharacter.get(id)?.state === 'learned')
      .map(({ id }) => id),
  );
  const planned = new Set(inRange.map(({ id }) => id));
  const levelProgress = plan.levels
    .filter(({ ordinal }) => ordinal > knownOrdinal && ordinal <= targetOrdinal)
    .map(({ ordinal: value, label }) => {
      const rows = inRange.filter(({ level }) => ordinal.get(level) === value);
      return {
        label,
        learned: rows.filter(({ id }) => learned.has(id)).length,
        target: rows.length,
      };
    });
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
      : milestone.characterIds.filter(
          (id) => planned.has(id) && !learned.has(id),
        ).length;
    return [{ id: milestone.id, goal: milestone.goal, remaining }];
  });
  // Teach it alongside the first milestone instead of after every other one.
  for (const { id, level } of inRange)
    if (isKnown(level)) priorities.set(id, 1);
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
      compareTeachingOrder(
        priorities,
        (id) => byCharacter.get(id)?.queue_priority ?? 0,
      ),
    );
  /** Picks the next characters for a lesson, or a replacement within one. */
  async function choose(slots: number) {
    return chooseMixedLesson({
      candidates,
      sentences: releaseFilesSchema.shape.sentences.parse(
        await loadSentences(database, release!.id),
      ),
      known: new Set(
        characters
          .data!.filter(({ id, level }) => {
            const state = byCharacter.get(id)?.state;
            return state ? state === 'learned' : isKnown(level);
          })
          .map(({ id }) => id),
      ),
      slots,
      rankOf: (id) => milestoneRank(priorities, id),
      isCore: (id) => isCoreCharacter(priorities, id),
      sentBack: (id) => (byCharacter.get(id)?.queue_priority ?? 0) > 0,
      active: characters.data!.filter(
        ({ id }) =>
          assignedToday.has(id) && byCharacter.get(id)?.state === 'assigned',
      ),
    });
  }
  return {
    releaseId: release.id,
    choose,
    milestoneOrder: progress.map(({ id }) => id),
    candidates,
    progress,
    levels: levelProgress,
    target: inRange.length,
    learned: learned.size,
  };
}
