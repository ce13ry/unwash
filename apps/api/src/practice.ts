import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { getAction } from './daily-assignment';
import { applyOperation } from './database/idempotency';
import { readLearningDay } from './learning-day';
import { selectQueue } from './learning-queue';
import { requeueLearned } from './library';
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
        decision: z.enum(['send_back', 'keep_practicing']).optional(),
      }),
    )
    .min(1)
    .max(1_000)
    .refine(
      (attempts) =>
        new Set(attempts.map(({ characterId }) => characterId)).size ===
        attempts.length,
      'A pass includes each character once.',
    )
    .refine((attempts) => {
      const decided = attempts.filter(({ decision }) => decision);
      return (
        decided.length <= 1 &&
        decided.every(({ result }) => result === 'missed')
      );
    }, 'A batch includes at most one decision, made after a miss.'),
});
const receipt = z.strictObject({ recorded: z.number().int().positive() });

const difficultyWindow = 5;
const difficultyMisses = 3;

/** Results that still count toward the prompt, oldest first. */
async function readWindows(
  database: NodePgDatabase,
  userId: string,
  trackId: string,
  lessonId: string,
) {
  // The window starts with this lesson, so a character learned again later
  // does not inherit old misses.
  const { rows } = await database.execute<{
    character_id: string;
    result: 'missed' | 'got_it';
  }>(sql`
    select attempt.character_id, attempt.result
    from unwash.practice_attempts as attempt
    where attempt.user_id = ${userId} and attempt.track_id = ${trackId}
      and attempt.occurred_at >= (
        select completed_at from unwash.lesson_instances where id = ${lessonId}
      )
      and not exists (
        select from unwash.practice_decisions as decision
        where decision.user_id = attempt.user_id and decision.track_id = attempt.track_id
          and decision.character_id = attempt.character_id
          and decision.occurred_at >= attempt.occurred_at
      )
    order by attempt.occurred_at, attempt.position
  `);
  const windows = new Map<string, ('missed' | 'got_it')[]>();
  for (const { character_id, result } of rows)
    windows.set(
      character_id,
      [...(windows.get(character_id) ?? []), result].slice(-difficultyWindow),
    );
  return windows;
}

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
      const windows = await readWindows(tx, userId, account.trackId, lesson.id);
      const { rows: learned } = await tx.execute<{ character_id: string }>(sql`
        select item.character_id from unwash.lesson_items as item
        join unwash.user_characters as character on character.character_id = item.character_id
          and character.user_id = ${userId} and character.track_id = ${account.trackId}
          and character.state = 'learned'
        where item.lesson_id = ${lesson.id}
      `);
      const learnedIds = new Set(
        learned.map(({ character_id }) => character_id),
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
            learned: learnedIds.has(characterId),
            recent: windows.get(characterId) ?? [],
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
    input: {
      lessonId,
      attempts: attempts.map(({ decision, ...attempt }) =>
        decision ? { ...attempt, decision } : attempt,
      ),
    },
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

      const decided = attempts.find(({ decision }) => decision);
      if (decided?.decision) {
        const { characterId, decision } = decided;
        const recent = (await readWindows(tx, userId, trackId, lessonId)).get(
          characterId,
        );
        // Another device may have answered this prompt already. Its decision
        // stands and this one does not reset the window again.
        const prompted =
          (recent ?? []).filter((result) => result === 'missed').length >=
          difficultyMisses;
        if (prompted)
          await tx.execute(sql`
            insert into unwash.practice_decisions (user_id, pass_id, track_id, character_id, choice)
            values (${userId}, ${operationId}, ${trackId}, ${characterId}, ${decision})
          `);
        // Sending back is always the learner's choice, and only a character
        // that is still learned can move.
        if (decision === 'send_back')
          await requeueLearned(tx, {
            userId,
            trackId,
            characterId,
            operationId,
            source: 'practice',
          });
      }

      // The row policy limits these deletes to rows older than 35 days.
      await tx.execute(sql`
        delete from unwash.practice_attempts
        where user_id = ${userId} and occurred_at < now() - interval '35 days'
      `);
      await tx.execute(sql`
        delete from unwash.practice_decisions
        where user_id = ${userId} and occurred_at < now() - interval '35 days'
      `);
      return { recorded: attempts.length };
    },
  });
}
