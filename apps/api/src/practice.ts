import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { getAction } from './daily-assignment';
import { applyOperation } from './database/idempotency';
import { readAccountDay } from './learning-day';
import { selectQueue } from './learning-queue';
import { loadContent, requeueLearned } from './library';
import { findLesson } from './lesson-session';
import {
  loadLearningAccount,
  lockLearningAccount,
} from './onboarding-completion';
import { teachingCharacterId } from './teaching-cards';

export const recordPassInput = z.strictObject({
  operationId: z.uuidv7(),
  periodId: z.uuid().nullable().optional(),
  /** The Monday of the deck's week, so a pass can be saved after it ends. */
  week: z.iso
    .date()
    .refine(
      (date) => new Date(date).getUTCDay() === 1,
      'A week starts Monday.',
    ),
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
const practiceWriteLimit = 60;

/**
 * Characters from lessons completed since the given Monday, once each with
 * their latest lesson. Looked up in steps because a single join depends on
 * table statistics.
 */
async function readWeek(
  database: NodePgDatabase,
  {
    userId,
    trackId,
    timezone,
    week,
  }: { userId: string; trackId: string; timezone: string; week: string },
) {
  const { rows: lessons } = await database.execute<{
    id: string;
    releaseId: string;
    completedAt: number;
    inWeek: boolean;
  }>(sql`
    select id, release_id as "releaseId", extract(epoch from completed_at)::float8 as "completedAt",
      (completed_at at time zone ${timezone})::date < ${week}::date + 7 as "inWeek"
    from unwash.lesson_instances
    where user_id = ${userId} and track_id = ${trackId}
      and (completed_at at time zone ${timezone})::date >= ${week}::date
    order by completed_at
  `);
  if (!lessons.length) return [];
  const { rows: items } = await database.execute<{
    lessonId: string;
    characterId: string;
  }>(sql`
    select lesson_id as "lessonId", character_id as "characterId"
    from unwash.lesson_items
    where lesson_id in ${lessons.map(({ id }) => id)} order by position
  `);
  const characters = new Map<
    string,
    {
      characterId: string;
      releaseId: string;
      learnedAt: number;
      inWeek: boolean;
    }
  >();
  for (const { id, releaseId, completedAt, inWeek } of lessons)
    for (const { lessonId, characterId } of items) {
      if (lessonId !== id) continue;
      const earlier = characters.get(characterId);
      // Deleting first moves a relearned character to its latest lesson.
      characters.delete(characterId);
      characters.set(characterId, {
        characterId,
        releaseId,
        learnedAt: completedAt,
        inWeek: inWeek || Boolean(earlier?.inWeek),
      });
    }
  return [...characters.values()];
}

/** Results that still count toward the prompt, oldest first. */
async function readWindows(
  database: NodePgDatabase,
  userId: string,
  trackId: string,
  characters: { characterId: string; learnedAt: number }[],
) {
  const ids = characters.map(({ characterId }) => characterId);
  const { rows: decisions } = await database.execute<{
    characterId: string;
    at: number;
  }>(sql`
    select character_id as "characterId",
      extract(epoch from max(occurred_at))::float8 as at
    from unwash.practice_decisions
    where user_id = ${userId} and track_id = ${trackId} and character_id in ${ids}
    group by character_id
  `);
  const { rows: attempts } = await database.execute<{
    characterId: string;
    result: 'missed' | 'got_it';
    at: number;
  }>(sql`
    select character_id as "characterId", result,
      extract(epoch from occurred_at)::float8 as at
    from unwash.practice_attempts
    where user_id = ${userId} and track_id = ${trackId} and character_id in ${ids}
    order by occurred_at, position
  `);
  // The window starts with the character's latest lesson, so one that was
  // learned again does not inherit old misses.
  const learnedAt = new Map(
    characters.map((character) => [character.characterId, character.learnedAt]),
  );
  const decidedAt = new Map(
    decisions.map(({ characterId, at }) => [characterId, at]),
  );
  const windows = new Map<string, ('missed' | 'got_it')[]>();
  for (const { characterId, result, at } of attempts)
    if (
      at >= learnedAt.get(characterId)! &&
      at > (decidedAt.get(characterId) ?? 0)
    )
      windows.set(
        characterId,
        [...(windows.get(characterId) ?? []), result].slice(-difficultyWindow),
      );
  return windows;
}

export function getWeekDeck(
  database: NodePgDatabase,
  userId: string,
  clock?: () => Date,
) {
  return database.transaction(
    async (tx) => {
      const account = await loadLearningAccount(tx, userId);
      const { trackId, profile } = account;
      if (!account.timezone) return { action: 'timezone_required' as const };
      const day = await readAccountDay(tx, userId, account, clock?.());
      const { timezone } = day;
      const week = day.week[0]!.date;
      const completed = await readWeek(tx, { userId, trackId, timezone, week });
      const { rows: states } = completed.length
        ? await tx.execute<{ characterId: string; state: string }>(sql`
            select character_id as "characterId", state from unwash.user_characters
            where user_id = ${userId} and track_id = ${trackId}
              and character_id in ${completed.map(({ characterId }) => characterId)}
          `)
        : { rows: [] };
      const stateOf = new Map(
        states.map(({ characterId, state }) => [characterId, state]),
      );
      // An unfinished lesson is about to teach its characters again.
      const characters = completed.filter(
        ({ characterId }) => stateOf.get(characterId) !== 'assigned',
      );
      if (!characters.length) {
        const lesson = await findLesson(tx, userId, { date: day.localDate });
        const action = getAction(
          lesson,
          lesson ? null : await selectQueue(tx, userId, account),
        );
        if (action === 'start' || action === 'resume')
          return { action: 'lesson_first' as const };
        return {
          action:
            action === 'unavailable'
              ? ('unavailable' as const)
              : ('empty' as const),
        };
      }

      const windows = await readWindows(tx, userId, trackId, characters);
      const cards = [];
      for (const { characterId, releaseId } of characters) {
        const { entries } = await loadContent(tx, releaseId);
        const { glyph, gloss, pinyin, zhuyin, audioKey } =
          entries.get(characterId)!.card;
        cards.push({
          characterId,
          glyph,
          gloss,
          pinyin,
          zhuyin,
          audioKey,
          learned: stateOf.get(characterId) === 'learned',
          recent: windows.get(characterId) ?? [],
        });
      }
      return {
        action: 'deck' as const,
        week,
        periodId: day.periodId,
        cards,
        track: profile.track,
        pronunciation: profile.pronunciation,
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

export function recordPass(
  database: NodePgDatabase,
  userId: string,
  { operationId, week, attempts, periodId }: z.infer<typeof recordPassInput>,
  clock?: () => Date,
) {
  return applyOperation(database, {
    userId,
    operationId,
    name:
      periodId === undefined
        ? 'practice.record_pass.v2'
        : 'practice.record_pass.v3',
    input: {
      week,
      ...(periodId === undefined ? {} : { periodId }),
      attempts: attempts.map(({ decision, ...attempt }) =>
        decision ? { ...attempt, decision } : attempt,
      ),
    },
    parseResult: (value) => receipt.parse(value),
    async apply(tx) {
      const account = await lockLearningAccount(tx, userId);
      // The account lock serializes fresh claims. Matching receipt retries
      // return before this check, including when the write budget is full.
      const {
        rows: [budget],
      } = await tx.execute<{ exceeded: boolean }>(sql`
        select count(*) > ${practiceWriteLimit} as exceeded from (
          select 1 from unwash.operation_idempotency
          where user_id = ${userId}
            and operation_name in ('practice.record_pass.v2', 'practice.record_pass.v3')
            and created_at > statement_timestamp() - interval '1 minute'
          limit ${practiceWriteLimit + 1}
        ) recent
      `);
      if (budget?.exceeded) throw new TRPCError({ code: 'TOO_MANY_REQUESTS' });

      const { trackId } = account;
      let timezone = account.timezone;
      if (periodId !== undefined && timezone) {
        const day = await readAccountDay(tx, userId, account, clock?.());
        const {
          rows: [scope],
        } = await tx.execute<{ timezone: string }>(sql`
          with periods as (
            select id, timezone, next_date as first_day, effective_at from unwash.learning_timezone_changes
            where user_id = ${userId} and effective_at <= ${day.serverNow}::timestamptz
            union all
            select null::uuid, ${timezone}, (${account.startedAt.toISOString()}::timestamptz at time zone ${timezone})::date,
              '-infinity'::timestamptz
          ),
          scoped as (
            select p.*, (
              select prior_date from unwash.learning_timezone_changes
              where user_id = ${userId} and effective_at > p.effective_at order by effective_at limit 1
            ) as last_day from periods p
          )
          select timezone from scoped
          where id is not distinct from ${periodId}::uuid
            and first_day <= ${week}::date + 6
            and least(last_day, ${day.localDate}::date) >= ${week}::date
        `);
        timezone = scope?.timezone ?? null;
      }
      const characters = new Map(
        timezone
          ? (await readWeek(tx, { userId, trackId, timezone, week })).map(
              (character) => [character.characterId, character],
            )
          : [],
      );
      if (
        attempts.some(({ characterId }) => !characters.get(characterId)?.inWeek)
      )
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'INVALID_PRACTICE_CARD',
        });

      // 'today' predates the weekly deck. It is still the only mode.
      const occurredAt = clock
        ? sql`${clock().toISOString()}::timestamptz`
        : sql`now()`;
      const rows = sql.join(
        attempts.map(
          ({ characterId, result }, index) =>
            sql`(${userId}::uuid, ${operationId}::uuid, ${index + 1}::integer, ${trackId}::uuid, ${characterId}::text, 'today', ${result}::text, ${occurredAt})`,
        ),
        sql`, `,
      );
      await tx.execute(sql`
        insert into unwash.practice_attempts
          (user_id, pass_id, position, track_id, character_id, mode, result, occurred_at)
        values ${rows}
      `);

      const decided = attempts.find(({ decision }) => decision);
      if (decided?.decision) {
        const { characterId, decision } = decided;
        const recent = (
          await readWindows(tx, userId, trackId, [characters.get(characterId)!])
        ).get(characterId);
        // Another device may have answered this prompt already. Its decision
        // stands and this one does not reset the window again.
        const prompted =
          (recent ?? []).filter((result) => result === 'missed').length >=
          difficultyMisses;
        if (prompted)
          await tx.execute(sql`
            insert into unwash.practice_decisions (user_id, pass_id, track_id, character_id, choice, occurred_at)
            values (${userId}, ${operationId}, ${trackId}, ${characterId}, ${decision}, ${occurredAt})
          `);
        // Sending back is always the learner's choice, and only a character
        // that is still learned can move.
        if (decision === 'send_back')
          await requeueLearned(tx, {
            userId,
            trackId,
            characterIds: [characterId],
            operationId,
            source: 'practice',
          });
      }

      // Only the pass's own week still counts toward the prompt. The row policy
      // also protects everything from the learner's current week.
      const weekStart = sql`(${week}::date::timestamp at time zone ${timezone})`;
      await tx.execute(sql`
        delete from unwash.practice_attempts
        where user_id = ${userId} and occurred_at < ${weekStart}
      `);
      await tx.execute(sql`
        delete from unwash.practice_decisions
        where user_id = ${userId} and occurred_at < ${weekStart}
      `);
      return { recorded: attempts.length };
    },
  });
}
