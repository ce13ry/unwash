import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import { selectQueue } from './learning-queue';
import { checkpointSchema, findLesson, lessonIdInput } from './lesson-session';
import { lockLearningAccount } from './onboarding-completion';
import { teachingCharacterId } from './teaching-cards';

export const alreadyKnowInput = lessonIdInput.extend({
  operationId: z.uuidv7(),
  revision: checkpointSchema.shape.revision,
  characterId: teachingCharacterId,
});
const receipt = z.strictObject({
  replacementId: teachingCharacterId.nullable(),
});

export function markAlreadyKnown(
  database: NodePgDatabase,
  userId: string,
  {
    operationId,
    lessonId,
    revision,
    characterId,
  }: z.infer<typeof alreadyKnowInput>,
) {
  return applyOperation(database, {
    userId,
    operationId,
    name: 'lesson.mark_already_known.v1',
    input: { lessonId, revision, characterId },
    parseResult: (value) => receipt.parse(value),
    async apply(tx) {
      const account = await lockLearningAccount(tx, userId);
      const { trackId } = account;
      const lesson = await findLesson(tx, userId, { id: lessonId });
      if (!lesson) throw new TRPCError({ code: 'NOT_FOUND' });
      if (
        lesson.completed ||
        lesson.section !== 'learn' ||
        lesson.revision !== revision
      )
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'CHECKPOINT_CHANGED',
        });

      const {
        rows: [item],
      } = await tx.execute<{ position: number }>(sql`
        select position from unwash.lesson_items as item
        where lesson_id = ${lessonId} and character_id = ${characterId}
          and not exists (
            select from unwash.learning_events as event
            where event.lesson_id = item.lesson_id and event.character_id = item.character_id
              and event.kind = 'marked_already_known'
          )
      `);
      if (!item)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'INVALID_TEACHING_ITEM',
        });

      const learned = await tx.execute(sql`
        update unwash.user_characters set state = 'learned', queue_priority = 0
        where user_id = ${userId} and track_id = ${trackId} and character_id = ${characterId} and state = 'assigned'
      `);
      if (learned.rowCount !== 1)
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'ASSIGNMENT_CHANGED',
        });

      // This event is both the exclusion marker and the dated learning history
      // consumed by the next warmup and by verification review selectors.
      await tx.execute(sql`
        insert into unwash.learning_events (lesson_id, character_id, kind)
        values (${lessonId}, ${characterId}, 'marked_already_known')
      `);

      const queue = await selectQueue(tx, userId, account, lesson);
      if (!queue) throw new Error('The pinned teaching queue is unavailable.');
      const replacementId = (await queue.choose(1))[0]?.id ?? null;
      if (replacementId) {
        await tx.execute(sql`
          insert into unwash.lesson_items (lesson_id, position, character_id, replaces_position)
          select ${lessonId}, max(position) + 1, ${replacementId}, ${item.position}
          from unwash.lesson_items where lesson_id = ${lessonId}
        `);
        await tx.execute(sql`
          insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
          values (${userId}, ${trackId}, ${replacementId}, 'assigned', 0)
          on conflict (user_id, track_id, character_id) do update set state = 'assigned', queue_priority = 0
        `);
        await tx.execute(sql`
          insert into unwash.learning_events (lesson_id, character_id, kind)
          values (${lessonId}, ${replacementId}, 'character_assigned')
        `);
      }

      await tx.execute(sql`
        update unwash.lesson_instances set checkpoint_revision = ${operationId}
        where id = ${lessonId} and user_id = ${userId}
      `);
      return { replacementId };
    },
  });
}
