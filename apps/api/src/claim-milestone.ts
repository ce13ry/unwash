import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import { applyOperation } from './database/idempotency';
import { findLesson, lessonIdInput } from './lesson-session';
import { lockLearningAccount } from './onboarding-completion';
import { loadSentences, loadSnapshot } from './release-snapshot';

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
  const { rows } = await database.execute<Award>(sql`
    select award.milestone_id, lesson.release_id
    from unwash.user_milestone_completions as award
    join unwash.lesson_instances as lesson on lesson.id = award.lesson_id
    where award.user_id = ${userId} and award.lesson_id = ${result.lessonId}
    order by award.rank, award.milestone_id
  `);
  return { achievements: await describeAwards(database, rows) };
}

/** Milestones whose achievement moment the learner has already seen. */
export async function listFinishedMilestones(
  database: NodePgDatabase,
  userId: string,
) {
  const { rows } = await database.execute<Award>(sql`
    select award.milestone_id, lesson.release_id
    from unwash.user_milestone_completions as award
    join unwash.lesson_instances as lesson on lesson.id = award.lesson_id
    where award.user_id = ${userId} and award.presented_at is not null
    order by award.completed_at desc, award.rank, award.milestone_id
  `);
  return { milestones: await describeAwards(database, rows) };
}

type Award = { milestone_id: string; release_id: string };
const awardContent = z.object({
  release: z.object({ intent: z.string() }),
  track: z.object({ languageTag: z.string() }),
  milestones: releaseFilesSchema.shape.milestones,
  sentences: z.array(z.object({ id: z.string(), text: z.string() })),
});

/** The goal and closing passage as they were in the release each was earned in. */
async function describeAwards(
  database: NodePgDatabase,
  awards: readonly Award[],
) {
  const contents = new Map<string, z.infer<typeof awardContent>>();
  const described = [];
  for (const { milestone_id, release_id } of awards) {
    let content = contents.get(release_id);
    if (!content) {
      content = awardContent.parse({
        ...(await loadSnapshot(database, release_id)),
        sentences: await loadSentences(database, release_id),
      });
      contents.set(release_id, content);
    }
    const milestone = content.milestones.find(({ id }) => id === milestone_id);
    if (!milestone) continue;
    const { id, goal, action, challenge } = milestone;
    const passage =
      challenge &&
      content.sentences.find((row) => row.id === challenge.sentenceId);
    described.push({
      id,
      goal,
      action,
      ...(passage && {
        challenge: {
          text: passage.text,
          language: content.track.languageTag,
          prompt: challenge!.prompt,
          answer: challenge!.answer,
          sample: content.release.intent === 'preview',
        },
      }),
    });
  }
  return described;
}
