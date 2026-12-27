import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { getContextReading } from './context-reading';
import { applyOperation } from './database/idempotency';
import {
  checkpointSchema,
  findLesson,
  lessonIdInput,
  readLessonItems,
  sections,
} from './lesson-session';
import { lockLearningAccount } from './onboarding-completion';
import { requeueInput, sendWarmupItemsBack } from './warmup';

const command = lessonIdInput.extend({
  operationId: z.uuidv7(),
  revision: checkpointSchema.shape.revision,
});
export const checkpointInput = z.discriminatedUnion('action', [
  command.extend({
    action: z.literal('complete_warmup'),
    requeue: requeueInput,
  }),
  command.extend({
    action: z.literal('complete_learn'),
  }),
  command.extend({
    action: z.literal('complete_review'),
  }),
  command.extend({
    action: z.literal('back'),
    section: checkpointSchema.shape.section,
    confirmed: z.literal(true),
  }),
]);

const forward = {
  complete_warmup: { from: 'warmup', to: 'learn' },
  complete_learn: { from: 'learn', to: 'review' },
  complete_review: { from: 'review', to: 'read' },
} as const;

export function moveCheckpoint(
  database: NodePgDatabase,
  userId: string,
  { operationId, ...input }: z.infer<typeof checkpointInput>,
) {
  const { lessonId, action, revision } = input;
  const requeue =
    input.action === 'complete_warmup' ? (input.requeue ?? []) : [];
  const receiptInput =
    input.action !== 'complete_warmup'
      ? input
      : {
          lessonId,
          action,
          revision,
          ...(requeue.length ? { requeue } : {}),
        };
  return applyOperation(database, {
    userId,
    operationId,
    name: 'lesson.move_checkpoint.v1',
    input: receiptInput,
    parseResult: (value) => checkpointSchema.parse(value),
    async apply(tx) {
      const account = await lockLearningAccount(tx, userId);
      const { trackId } = account;
      const lesson = await findLesson(tx, userId, { id: input.lessonId });
      if (!lesson) throw new TRPCError({ code: 'NOT_FOUND' });
      if (lesson.completed || lesson.revision !== input.revision) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'CHECKPOINT_CHANGED',
        });
      }
      const section =
        input.action === 'back' ? input.section : forward[input.action].to;
      const allowed =
        input.action === 'back'
          ? sections.indexOf(section) < sections.indexOf(lesson.section)
          : lesson.section === forward[input.action].from;
      if (!allowed)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'INVALID_SECTION_TRANSITION',
        });

      if (input.action === 'complete_warmup') {
        await sendWarmupItemsBack(tx, {
          userId,
          trackId,
          lessonId,
          selected: requeue,
        });
      }
      const readingIds =
        input.action === 'complete_review'
          ? (
              await getContextReading(
                tx,
                userId,
                account,
                lesson,
                await readLessonItems(tx, lessonId),
              )
            ).map(({ id }) => id)
          : null;

      // The current section represents the contiguous prefix of completed checkpoints.
      // Moving back truncates that prefix at the destination, leaving assignment rows intact.
      await tx.execute(sql`
        update unwash.lesson_instances set current_section = ${section}, checkpoint_revision = ${operationId},
          reading_sentence_ids = ${
            readingIds === null
              ? sql`null`
              : sql`array(select jsonb_array_elements_text(${JSON.stringify(readingIds)}::jsonb))`
          }
        where id = ${lesson.id} and user_id = ${userId}
      `);
      return { section, revision: operationId };
    },
  });
}
