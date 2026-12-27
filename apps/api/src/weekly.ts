import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { applyOperation } from './database/idempotency';
import { readAccountDay, readLearningDay } from './learning-day';
import { selectQueue } from './learning-queue';
import { loadContent, requeueLearned } from './library';
import {
  loadLearningAccount,
  lockLearningAccount,
} from './onboarding-completion';
import { teachingCharacterId } from './teaching-cards';

export const openReviewInput = z.strictObject({});
export const completeReviewInput = z.strictObject({
  operationId: z.uuidv7(),
  /** The Monday of the reviewed week, so it can be saved after midnight. */
  week: z.iso
    .date()
    .refine(
      (date) => new Date(date).getUTCDay() === 1,
      'A week starts Monday.',
    ),
  sendBack: z
    .array(teachingCharacterId)
    .max(1_000)
    .transform((ids) => [...new Set(ids)].sort()),
});

const schemaVersion = 1;
const count = z.int().nonnegative();
const milestone = z.object({ id: z.string(), goal: z.string() });
const reportSchema = z.object({
  daysPracticed: count,
  charactersLearned: count,
  charactersReviewed: count,
  charactersSentBack: count,
  milestonesReached: z.array(milestone),
  /** Null when no curriculum was available as the report was saved. */
  progress: z
    .object({
      learned: count,
      target: count,
      next: milestone.extend({ remaining: count }).nullable(),
    })
    .nullable(),
});
type Report = z.infer<typeof reportSchema>;

type ReviewItem = { characterId: string; releaseId: string; eventId: number };
type Week = {
  userId: string;
  trackId: string;
  timezone: string;
  /** The week's Monday. */
  week: string;
};

function addDays(date: string, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/**
 * The week's lessons and lifecycle events, with local dates. Looked up in steps
 * because a single join depends on table statistics.
 */
async function readHistory(
  database: NodePgDatabase,
  { userId, trackId, timezone, week }: Week,
) {
  const sunday = addDays(week, 6);
  const inWeek = (date: string) => date >= week && date <= sunday;
  // Already Know takes effect before its lesson is finished, so unfinished
  // lessons can hold events from this week too.
  const { rows: lessons } = await database.execute<{
    id: string;
    releaseId: string;
    localDate: string;
    completed: boolean;
    warmedUp: boolean;
  }>(sql`
    select id, release_id as "releaseId", to_char(local_date, 'YYYY-MM-DD') as "localDate",
      completed_at is not null as completed,
      completed_at is not null or current_section is not null as "warmedUp"
    from unwash.lesson_instances
    where user_id = ${userId} and track_id = ${trackId}
      and (local_date >= ${week}::date or completed_at is null
        or (completed_at at time zone ${timezone})::date >= ${week}::date)
  `);
  const { rows: events } = lessons.length
    ? await database.execute<{
        id: number;
        lessonId: string;
        characterId: string;
        kind:
          'character_learned' | 'marked_already_known' | 'character_requeued';
        reason: 'context' | null;
        date: string;
      }>(sql`
        select id::float8 as id, lesson_id as "lessonId", character_id as "characterId", kind, reason,
          to_char(occurred_at at time zone ${timezone}, 'YYYY-MM-DD') as date
        from unwash.learning_events
        where lesson_id in ${lessons.map(({ id }) => id)}
          and kind in ('character_learned', 'marked_already_known', 'character_requeued')
        order by id
      `)
    : { rows: [] };
  return { lessons, events, inWeek };
}
type History = Awaited<ReturnType<typeof readHistory>>;

/** Each character's latest learning event, oldest first. */
function latestLearned(history: History, include: (date: string) => boolean) {
  const releases = new Map(
    history.lessons.map(({ id, releaseId }) => [id, releaseId]),
  );
  const learned = new Map<string, ReviewItem>();
  for (const { id, lessonId, characterId, kind, date } of history.events) {
    if (kind === 'character_requeued' || !include(date)) continue;
    learned.delete(characterId);
    learned.set(characterId, {
      characterId,
      releaseId: releases.get(lessonId)!,
      eventId: id,
    });
  }
  return learned;
}

async function readLearnedIds(
  database: NodePgDatabase,
  { userId, trackId }: Week,
  ids: string[],
) {
  if (!ids.length) return new Set<string>();
  const { rows } = await database.execute<{ id: string }>(sql`
    select character_id as id from unwash.user_characters
    where user_id = ${userId} and track_id = ${trackId}
      and character_id in ${ids} and state = 'learned'
  `);
  return new Set(rows.map(({ id }) => id));
}

async function findReport(
  database: NodePgDatabase,
  userId: string,
  week: string,
) {
  const {
    rows: [saved],
  } = await database.execute<{ schemaVersion: number; report: unknown }>(sql`
    select schema_version as "schemaVersion", report from unwash.weekly_reports
    where user_id = ${userId} and week_start = ${week}::date
  `);
  return (
    saved && {
      schemaVersion: saved.schemaVersion,
      weekStart: week,
      weekEnd: addDays(week, 6),
      ...reportSchema.parse(saved.report),
    }
  );
}

export const reportInput = z.strictObject({
  week: completeReviewInput.shape.week,
});

export async function getReport(
  database: NodePgDatabase,
  userId: string,
  week: string,
) {
  await loadLearningAccount(database, userId);
  const report = await findReport(database, userId, week);
  if (!report) throw new TRPCError({ code: 'NOT_FOUND' });
  return report;
}

export async function hasReport(
  database: NodePgDatabase,
  userId: string,
  week: string,
) {
  return Boolean(await findReport(database, userId, week));
}

async function findReview(
  database: NodePgDatabase,
  userId: string,
  week: string,
) {
  const {
    rows: [review],
  } = await database.execute<{ timezone: string; items: ReviewItem[] }>(sql`
    select timezone, items from unwash.weekly_reviews
    where user_id = ${userId} and week_start = ${week}::date
  `);
  return review;
}

/** Opens Sunday's review. The first open fixes its characters. */
export function openReview(
  database: NodePgDatabase,
  userId: string,
  clock?: () => Date,
) {
  return database.transaction(async (tx) => {
    const account = await lockLearningAccount(tx, userId);
    const { trackId, profile } = account;
    if (!account.timezone) return { action: 'timezone_required' as const };
    const day = await readAccountDay(tx, userId, account, clock?.());
    const { timezone } = day;
    if (day.weekday !== 7) return { action: 'not_sunday' as const };
    const week = day.week[0]!.date;
    const report = await findReport(tx, userId, week);
    if (report) return { action: 'report' as const, report };

    const scope = { userId, trackId, timezone, week };
    let items = (await findReview(tx, userId, week))?.items;
    if (!items) {
      const history = await readHistory(tx, scope);
      const learned = latestLearned(history, history.inWeek);
      if (!learned.size) return { action: 'empty' as const };
      const current = await readLearnedIds(tx, scope, [...learned.keys()]);
      items = [...learned.values()].filter(({ characterId }) =>
        current.has(characterId),
      );
      await tx.execute(sql`
        delete from unwash.weekly_reviews where user_id = ${userId} and week_start < ${week}::date
      `);
      await tx.execute(sql`
        insert into unwash.weekly_reviews (user_id, week_start, timezone, items)
        values (${userId}, ${week}, ${timezone}, ${JSON.stringify(items)}::jsonb)
      `);
    }

    const current = await readLearnedIds(
      tx,
      scope,
      items.map(({ characterId }) => characterId),
    );
    const cards = [];
    for (const { characterId, releaseId } of items) {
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
        requeued: !current.has(characterId),
      });
    }
    return {
      action: 'review' as const,
      week,
      cards,
      track: profile.track,
      pronunciation: profile.pronunciation,
    };
  });
}

async function countDaysPracticed(
  database: NodePgDatabase,
  { userId, trackId, timezone, week }: Week,
  { lessons, inWeek }: History,
) {
  const { rows } = await database.execute<{ date: string }>(sql`
    select distinct to_char(occurred_at at time zone ${timezone}, 'YYYY-MM-DD') as date
    from unwash.practice_attempts
    where user_id = ${userId} and track_id = ${trackId}
      and (occurred_at at time zone ${timezone})::date between ${week}::date and ${week}::date + 6
  `);
  return new Set([
    ...lessons
      .filter(({ completed, localDate }) => completed && inWeek(localDate))
      .map(({ localDate }) => localDate),
    ...rows.map(({ date }) => date),
  ]).size;
}

async function countReviewed(
  database: NodePgDatabase,
  { lessons, inWeek }: History,
  items: ReviewItem[],
) {
  const reviewed = new Set(items.map(({ characterId }) => characterId));
  const ids = lessons
    .filter(({ warmedUp, localDate }) => warmedUp && inWeek(localDate))
    .map(({ id }) => id);
  if (ids.length) {
    const { rows } = await database.execute<{ items: ReviewItem[] }>(sql`
      select items from unwash.lesson_warmups where lesson_id in ${ids}
    `);
    for (const warmup of rows)
      for (const { characterId } of warmup.items) reviewed.add(characterId);
  }
  return reviewed.size;
}

/** Characters that were learned and then returned to To-Learn. */
async function countSentBack(
  database: NodePgDatabase,
  { userId, trackId, timezone, week }: Week,
  { events, inWeek }: History,
  now: string[],
) {
  const sentBack = new Set(now);
  const requeued = events.filter(
    ({ kind, date }) => kind === 'character_requeued' && inWeek(date),
  );
  // Reading also returns characters that were new in that lesson and never
  // became learned. Those were assigned there and not marked Already Know.
  const readings = requeued.filter(({ reason }) => reason === 'context');
  const { rows: assigned } = readings.length
    ? await database.execute<{ lessonId: string; characterId: string }>(sql`
        select lesson_id as "lessonId", character_id as "characterId" from unwash.lesson_items
        where lesson_id in ${[...new Set(readings.map(({ lessonId }) => lessonId))]}
      `)
    : { rows: [] };
  const key = (event: { lessonId: string; characterId: string }) =>
    event.lessonId + ' ' + event.characterId;
  const neverLearned = new Set(assigned.map(key));
  for (const event of events)
    if (event.kind === 'marked_already_known') neverLearned.delete(key(event));
  for (const event of requeued)
    if (event.reason !== 'context' || !neverLearned.has(key(event)))
      sentBack.add(event.characterId);

  // A review saved after midnight belongs to the week it started in, so its
  // rows are counted only with that review.
  const { rows: outside } = await database.execute<{ id: string }>(sql`
    select character_id as id from unwash.character_requeues
    where user_id = ${userId} and track_id = ${trackId} and source <> 'sunday'
      and (occurred_at at time zone ${timezone})::date between ${week}::date and ${week}::date + 6
  `);
  for (const { id } of outside) sentBack.add(id);
  return sentBack.size;
}

async function readMilestonesReached(
  database: NodePgDatabase,
  { userId, timezone, week }: Week,
) {
  const { rows } = await database.execute<{
    id: string;
    releaseId: string;
  }>(sql`
    select award.milestone_id as id, lesson.release_id as "releaseId"
    from unwash.user_milestone_completions as award
    join unwash.lesson_instances as lesson on lesson.id = award.lesson_id
    where award.user_id = ${userId}
      and (award.completed_at at time zone ${timezone})::date between ${week}::date and ${week}::date + 6
    order by award.completed_at, award.rank, award.milestone_id
  `);
  const reached = [];
  for (const { id, releaseId } of rows) {
    const { milestones } = await loadContent(database, releaseId);
    const found = milestones.find((milestone) => milestone.id === id);
    if (found) reached.push({ id, goal: found.goal });
  }
  return reached;
}

const receipt = z.strictObject({ created: z.boolean() });

/** Saves the send backs and the week's report together. */
export async function completeReview(
  database: NodePgDatabase,
  userId: string,
  { operationId, week, sendBack }: z.infer<typeof completeReviewInput>,
  clock?: () => Date,
  afterCompletion?: () => void,
) {
  const { created } = await applyOperation(
    database,
    {
      userId,
      operationId,
      name: 'weekly.complete_review.v1',
      input: { week, sendBack },
      parseResult: (value) => receipt.parse(value),
      async apply(tx) {
        const account = await lockLearningAccount(tx, userId);
        // Another device finished first. Its report stands.
        if (await findReport(tx, userId, week)) return { created: false };
        const review = await findReview(tx, userId, week);
        if (!review)
          throw new TRPCError({ code: 'CONFLICT', message: 'REVIEW_NOT_OPEN' });
        const { timezone, items } = review;
        const { localDate } = await readLearningDay(
          tx,
          timezone,
          account.startedAt,
          clock?.(),
        );
        if (localDate > addDays(week, 7))
          throw new TRPCError({ code: 'CONFLICT', message: 'REVIEW_CLOSED' });
        const reviewed = new Map(items.map((item) => [item.characterId, item]));
        if (sendBack.some((id) => !reviewed.has(id)))
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'INVALID_REVIEW_SELECTION',
          });

        const scope = { userId, trackId: account.trackId, timezone, week };
        const history = await readHistory(tx, scope);
        // A character learned again since the review opened stays learned.
        const latest = latestLearned(history, () => true);
        const moved = await requeueLearned(tx, {
          userId,
          trackId: account.trackId,
          characterIds: sendBack.filter(
            (id) => (latest.get(id)?.eventId ?? 0) <= reviewed.get(id)!.eventId,
          ),
          operationId,
          source: 'sunday',
        });
        const queue = await selectQueue(tx, userId, account);
        const report: Report = {
          daysPracticed: await countDaysPracticed(tx, scope, history),
          charactersLearned: latestLearned(history, history.inWeek).size,
          charactersReviewed: await countReviewed(tx, history, items),
          charactersSentBack: await countSentBack(tx, scope, history, moved),
          milestonesReached: await readMilestonesReached(tx, scope),
          progress: queue && {
            learned: queue.learned,
            target: queue.target,
            next: queue.progress.find(({ remaining }) => remaining > 0) ?? null,
          },
        };
        await tx.execute(sql`
        insert into unwash.weekly_reports (user_id, week_start, schema_version, report)
        values (${userId}, ${week}, ${schemaVersion}, ${JSON.stringify(report)}::jsonb)
      `);
        await tx.execute(sql`
        delete from unwash.weekly_reviews where user_id = ${userId} and week_start = ${week}::date
      `);
        return { created: true };
      },
    },
    ({ created }) => {
      if (created) afterCompletion?.();
    },
  );
  const report = await findReport(database, userId, week);
  if (!report) throw new Error('The saved weekly report is missing.');
  return { action: 'report' as const, created, report };
}
