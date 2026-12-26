import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { getAction } from './daily-assignment';
import { applyOperation } from './database/idempotency';
import { readLearningDay } from './learning-day';
import { selectQueue } from './learning-queue';
import { findLesson, lessonIdInput, readLessonItems } from './lesson-session';
import {
  loadLearningAccount,
  lockLearningAccount,
} from './onboarding-completion';
import { getTeachingCards, teachingCharacterId } from './teaching-cards';

export const recordPassInput = lessonIdInput.extend({
  operationId: z.uuidv7(),
  attempts: z
    .array(
      z.strictObject({
        characterId: teachingCharacterId,
        result: z.enum(['missed', 'got_it']),
      }),
    )
    .min(1)
    .max(1_000)
    .refine(
      (attempts) =>
        new Set(attempts.map(({ characterId }) => characterId)).size ===
        attempts.length,
      'A pass includes each character once.',
    ),
});
const receipt = z.strictObject({ recorded: z.number().int().positive() });

export function getTodayDeck(
  database: NodePgDatabase,
  userId: string,
  clock?: () => Date,
) {
  return database.transaction(
    async (tx) => {
      const account = await loadLearningAccount(tx, userId);
      if (!account.timezone) return { action: 'timezone_required' as const };
      const day = await readLearningDay(
        tx,
        account.timezone,
        account.startedAt,
        clock?.(),
      );
      const lesson = await findLesson(tx, userId, { date: day.localDate });
      if (!lesson?.completed) {
        const action = getAction(
          day,
          lesson,
          lesson ? null : await selectQueue(tx, userId, account),
        );
        if (
          action === 'sunday' ||
          action === 'unavailable' ||
          action === 'empty'
        )
          return { action } as const;
        return { action: 'lesson_first' as const };
      }
      const items = await readLessonItems(tx, lesson.id);
      const cards = await getTeachingCards(
        tx,
        lesson.releaseId,
        items.map(({ characterId }) => characterId),
      );
      return {
        action: 'deck' as const,
        lessonId: lesson.id,
        cards: cards.map(
          ({ characterId, glyph, gloss, pinyin, zhuyin, audioKey }) => ({
            characterId,
            glyph,
            gloss,
            pinyin,
            zhuyin,
            audioKey,
          }),
        ),
        track: account.profile.track,
        pronunciation: account.profile.pronunciation,
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

export function recordPass(
  database: NodePgDatabase,
  userId: string,
  { operationId, lessonId, attempts }: z.infer<typeof recordPassInput>,
) {
  return applyOperation(database, {
    userId,
    operationId,
    name: 'practice.record_pass.v1',
    input: { lessonId, attempts },
    parseResult: (value) => receipt.parse(value),
    async apply(tx) {
      const { trackId } = await lockLearningAccount(tx, userId);
      const lesson = await findLesson(tx, userId, { id: lessonId });
      if (!lesson) throw new TRPCError({ code: 'NOT_FOUND' });
      if (!lesson.completed)
        throw new TRPCError({ code: 'CONFLICT', message: 'LESSON_INCOMPLETE' });

      const deck = new Set(
        (await readLessonItems(tx, lessonId)).map(
          ({ characterId }) => characterId,
        ),
      );
      if (attempts.some(({ characterId }) => !deck.has(characterId)))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'INVALID_PRACTICE_CARD',
        });

      const rows = sql.join(
        attempts.map(
          ({ characterId, result }, index) =>
            sql`(${userId}::uuid, ${operationId}::uuid, ${index + 1}::integer, ${trackId}::uuid, ${characterId}::text, 'today', ${result}::text)`,
        ),
        sql`, `,
      );
      await tx.execute(sql`
        insert into unwash.practice_attempts
          (user_id, pass_id, position, track_id, character_id, mode, result)
        values ${rows}
      `);
      return { recorded: attempts.length };
    },
  });
}
