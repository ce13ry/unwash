import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import { eligibleMilestones, readPlanContent } from './learning-plan-rules';
import type { lockLearningAccount } from './onboarding-completion';

export async function awardMilestones(
  database: NodePgDatabase,
  userId: string,
  account: Awaited<ReturnType<typeof lockLearningAccount>>,
  lesson: { id: string; releaseId: string },
) {
  const { rows: priorities } = await database.execute<{
    milestone_id: string;
    rank: number;
  }>(sql`
    select milestone_id, rank from unwash.user_milestone_priorities
    where user_id = ${userId}
  `);
  if (!priorities.length) return;
  const {
    rows: [release],
  } = await database.execute<{ snapshot: { milestones: unknown } }>(sql`
    select snapshot from unwash.curriculum_releases
    where id = ${lesson.releaseId} and track_id = ${account.trackId}
  `);
  const plan = readPlanContent(release?.snapshot, account.profile.track);
  if (!plan)
    throw new Error(
      'Milestone eligibility is missing from the pinned release.',
    );
  const milestones = releaseFilesSchema.shape.milestones.parse(
    release?.snapshot.milestones,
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
  const { rows: learned } = await database.execute<{
    character_id: string;
    learned_here: boolean;
  }>(sql`
    select character.character_id, exists (
      select from unwash.learning_events as event
      where event.lesson_id = ${lesson.id} and event.character_id = character.character_id
        and event.kind in ('character_learned', 'marked_already_known')
    ) as learned_here
    from unwash.user_characters as character
    where character.user_id = ${userId} and character.track_id = ${account.trackId}
      and character.state = 'learned'
  `);
  const learnedIds = new Set(learned.map(({ character_id }) => character_id));
  const learnedHere = new Set(
    learned
      .filter(({ learned_here }) => learned_here)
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
    insert into unwash.user_milestone_completions (user_id, milestone_id, lesson_id, rank)
    select ${userId}, milestone_id, ${lesson.id}, rank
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
