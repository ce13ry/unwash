import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  levelsSchema,
  releaseFilesSchema,
} from '../scripts/curriculum/schemas';
import { eligibleMilestones, readPlanContent } from './learning-plan-rules';
import type { lockLearningAccount } from './onboarding-completion';
import { loadSnapshot } from './release-snapshot';

export async function awardMilestones(
  database: NodePgDatabase,
  userId: string,
  account: Awaited<ReturnType<typeof lockLearningAccount>>,
  lesson: { id: string; releaseId: string; completedAt: string },
) {
  const { rows: priorities } = await database.execute<{
    milestone_id: string;
    rank: number;
  }>(sql`
    select milestone_id, rank from unwash.user_milestone_priorities
    where user_id = ${userId}
  `);
  if (!priorities.length) return;
  const snapshot = await loadSnapshot(database, lesson.releaseId);
  const plan = readPlanContent(snapshot, account.profile.track);
  if (!plan)
    throw new Error(
      'Milestone eligibility is missing from the pinned release.',
    );
  const milestones = releaseFilesSchema.shape.milestones.parse(
    snapshot?.milestones,
  );
  const characters = releaseFilesSchema.shape.characters.parse(
    snapshot?.characters,
  );
  const requiredByMilestone = new Map(
    milestones.map(({ id, characterIds }) => [id, characterIds]),
  );
  const eligible = new Set(
    eligibleMilestones(
      plan.milestones,
      account.startOrdinal,
      account.targetOrdinal,
    ).map(({ id }) => id),
  );
  const { rows: records } = await database.execute<{
    character_id: string;
    learned: boolean;
    learned_here: boolean;
  }>(sql`
    select character.character_id, character.state = 'learned' as learned, exists (
      select from unwash.learning_events as event
      where event.lesson_id = ${lesson.id} and event.character_id = character.character_id
        and event.kind in ('character_learned', 'marked_already_known')
    ) as learned_here
    from unwash.user_characters as character
    where character.user_id = ${userId} and character.track_id = ${account.trackId}
  `);
  const learnedIds = new Set(
    records.flatMap(({ character_id, learned }) =>
      learned ? [character_id] : [],
    ),
  );
  // Characters from known levels have no record unless the learner missed them.
  const recorded = new Set(records.map(({ character_id }) => character_id));
  const levelOf = new Map(
    levelsSchema
      .parse(snapshot?.levels)
      .map(({ code, ordinal }) => [code, ordinal]),
  );
  for (const { id, level } of characters)
    if (levelOf.get(level)! <= account.knownOrdinal && !recorded.has(id))
      learnedIds.add(id);
  const learnedHere = new Set(
    records
      .filter(({ learned, learned_here }) => learned && learned_here)
      .map(({ character_id }) => character_id),
  );
  const earned = priorities.filter(({ milestone_id }) => {
    const required = requiredByMilestone.get(milestone_id);
    return (
      eligible.has(milestone_id) &&
      required &&
      required.some((id) => learnedHere.has(id)) &&
      required.every((id) => learnedIds.has(id))
    );
  });
  if (!earned.length) return;

  await database.execute(sql`
    insert into unwash.user_milestone_completions (user_id, milestone_id, lesson_id, rank, completed_at)
    select ${userId}, milestone_id, ${lesson.id}, rank, ${lesson.completedAt}::timestamptz
    from jsonb_to_recordset(${JSON.stringify(earned)}::jsonb) as chosen(milestone_id text, rank smallint)
    on conflict (user_id, milestone_id) do nothing
  `);
}

export async function pendingAchievementLesson(
  database: NodePgDatabase,
  userId: string,
  lessonId?: string,
) {
  const {
    rows: [pending],
  } = await database.execute<{ lesson_id: string }>(sql`
    select lesson_id from unwash.user_milestone_completions
    where user_id = ${userId} and presented_at is null
      ${lessonId ? sql`and lesson_id = ${lessonId}` : sql``}
    order by completed_at, lesson_id limit 1
  `);
  return pending?.lesson_id;
}

export async function hasFinishedMilestones(
  database: NodePgDatabase,
  userId: string,
) {
  const { rows } = await database.execute(sql`
    select from unwash.user_milestone_completions
    where user_id = ${userId} and presented_at is not null limit 1
  `);
  return rows.length > 0;
}
