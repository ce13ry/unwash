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
} from './lesson-session';
import { lockLearningAccount } from './onboarding-completion';
import { awardMilestones } from './milestone-awards';
import { teachingCharacterId } from './teaching-cards';

export const completeContextInput = lessonIdInput.extend({
  operationId: z.uuidv7(),
  revision: checkpointSchema.shape.revision,
  unknown: z
    .array(teachingCharacterId)
    .max(10_000)
    .transform((ids) => [...new Set(ids)].sort()),
});
const receipt = lessonIdInput;

export function completeContextReading(
  database: NodePgDatabase,
  userId: string,
  {
    operationId,
    lessonId,
    revision,
    unknown,
  }: z.infer<typeof completeContextInput>,
  clock?: () => Date,
  afterCompletion?: () => void,
) {
  return applyOperation(
    database,
    {
      userId,
      operationId,
      name: 'lesson.complete_context_reading.v1',
      input: { lessonId, revision, unknown },
      parseResult: (value) => receipt.parse(value),
      async apply(tx) {
        const account = await lockLearningAccount(tx, userId);
        const { trackId } = account;
        const lesson = await findLesson(tx, userId, { id: lessonId });
        if (!lesson) throw new TRPCError({ code: 'NOT_FOUND' });
        if (
          lesson.completed ||
          lesson.section !== 'read' ||
          lesson.revision !== revision
        )
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'CHECKPOINT_CHANGED',
          });

        const items = await readLessonItems(tx, lessonId);
        const reading = await getContextReading(
          tx,
          userId,
          account,
          lesson,
          items,
        );
        const targets = new Set(
          reading.flatMap(({ spans }) =>
            spans.map(({ characterId }) => characterId),
          ),
        );
        if (unknown.some((id) => !targets.has(id)))
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'INVALID_READING_SELECTION',
          });

        const selected = new Set(unknown);
        const active = new Set(
          items
            .filter(({ alreadyKnown }) => !alreadyKnown)
            .map(({ characterId }) => characterId),
        );
        // A character from a known level gets its first record here.
        await tx.execute(sql`
          insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
          select ${userId}, ${trackId}, id, 'learned', 0
          from jsonb_array_elements_text(${JSON.stringify(unknown)}::jsonb) as id
          on conflict (user_id, track_id, character_id) do nothing
        `);
        const learned = [...active].filter((id) => !selected.has(id));
        const changes = [
          ...learned.map((id) => ({
            id,
            before: 'assigned',
            after: 'learned',
          })),
          ...unknown.map((id) => ({
            id,
            before: active.has(id) ? 'assigned' : 'learned',
            after: 'queued',
          })),
        ];
        const completedAt =
          clock?.().toISOString() ??
          (
            await tx.execute<{ now: string }>(
              sql`select clock_timestamp()::text as now`,
            )
          ).rows[0]!.now;
        const completionTime = sql`${completedAt}::timestamptz`;
        const events = await tx.execute(sql`
        with changed as (
          update unwash.user_characters as character
          set state = choice.after, queue_priority = case when choice.after = 'queued' then 1 else 0 end
          from jsonb_to_recordset(${JSON.stringify(changes)}::jsonb) as choice(id text, before text, after text)
          where character.user_id = ${userId} and character.track_id = ${trackId}
            and character.character_id = choice.id and character.state = choice.before
          returning character.character_id, character.state
        )
        insert into unwash.learning_events (lesson_id, character_id, kind, reason, occurred_at)
        select ${lessonId}, character_id,
          case when state = 'queued' then 'character_requeued' else 'character_learned' end,
          case when state = 'queued' then 'context' end, ${completionTime}
        from changed
      `);
        if (events.rowCount !== changes.length)
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'ASSIGNMENT_CHANGED',
          });

        const readingIds = reading.map(({ id }) => id);
        await tx.execute(sql`
        update unwash.lesson_instances set completed_at = ${completionTime}, checkpoint_revision = ${operationId},
          reading_sentence_ids = array(select jsonb_array_elements_text(${JSON.stringify(readingIds)}::jsonb))
        where id = ${lessonId} and user_id = ${userId}
      `);
        await tx.execute(sql`
        insert into unwash.learning_events (lesson_id, kind, occurred_at)
        values (${lessonId}, 'lesson_completed', ${completionTime})
      `);
        await awardMilestones(tx, userId, account, { ...lesson, completedAt });
        return { lessonId };
      },
    },
    afterCompletion,
  );
}
