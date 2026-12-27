import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import { findLesson, lessonIdInput } from './lesson-session';
import { lockLearningAccount } from './onboarding-completion';

export const claimAchievementInput = lessonIdInput.extend({
  operationId: z.uuidv7(),
});
const receipt = lessonIdInput.extend({ presented: z.boolean() });

export async function claimAchievement(
  database: NodePgDatabase,
  userId: string,
  { lessonId, operationId }: z.infer<typeof claimAchievementInput>,
) {
  const result = await applyOperation(database, {
    userId,
    operationId,
    name: 'lesson.claim_achievement.v1',
    input: { lessonId },
    parseResult: (value) => receipt.parse(value),
    async apply(tx) {
      await lockLearningAccount(tx, userId);
      const lesson = await findLesson(tx, userId, { id: lessonId });
      if (!lesson) throw new TRPCError({ code: 'NOT_FOUND' });
      if (!lesson.completed)
        throw new TRPCError({ code: 'CONFLICT', message: 'LESSON_INCOMPLETE' });

      const claimed = await tx.execute(sql`
        update unwash.user_milestone_completions
        set presented_at = greatest(clock_timestamp(), completed_at)
        where user_id = ${userId} and lesson_id = ${lessonId} and presented_at is null
      `);
      return { lessonId, presented: Boolean(claimed.rowCount) };
    },
  });
  if (!result.presented) return { achievements: [] };
  // A receipt stores only the lesson reference. Award membership and order
  // are stable, and the text comes from the immutable release that was earned.
  const { rows } = await database.execute<{
    id: string;
    goal: string;
    action: string;
    challenge: {
      text: string;
      language: string;
      prompt: string;
      answer: string;
      sample: boolean;
    } | null;
  }>(sql`
    select award.milestone_id as id, milestone ->> 'goal' as goal, milestone ->> 'action' as action,
      case when passage is not null then jsonb_build_object(
        'text', passage ->> 'text',
        'language', release.snapshot #>> '{track,languageTag}',
        'prompt', milestone #>> '{challenge,prompt}',
        'answer', milestone #>> '{challenge,answer}',
        'sample', release.snapshot #>> '{release,intent}' = 'preview'
      ) end as challenge
    from unwash.user_milestone_completions as award
    join unwash.lesson_instances as lesson on lesson.id = award.lesson_id
    join unwash.curriculum_releases as release on release.id = lesson.release_id
    cross join lateral jsonb_array_elements(release.snapshot -> 'milestones') as milestone
    left join lateral jsonb_array_elements(release.snapshot -> 'sentences') as passage
      on passage ->> 'id' = milestone #>> '{challenge,sentenceId}'
    where award.user_id = ${userId} and award.lesson_id = ${result.lessonId}
      and milestone ->> 'id' = award.milestone_id
    order by award.rank, award.milestone_id
  `);
  return {
    achievements: rows.map(({ challenge, ...award }) =>
      challenge ? { ...award, challenge } : award,
    ),
  };
}
