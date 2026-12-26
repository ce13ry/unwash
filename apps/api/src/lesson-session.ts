import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { loadLearningAccount } from './onboarding-completion';
import { getTeachingCards } from './teaching-cards';
import { getWarmup } from './warmup';

export const sections = ['warmup', 'learn', 'review', 'read'] as const;
export const lessonIdInput = z.strictObject({ lessonId: z.uuid() });
export const checkpointSchema = z.object({
  section: z.enum(sections),
  revision: z.uuidv7().nullable(),
});
export type Checkpoint = z.infer<typeof checkpointSchema>;
export type Lesson = Checkpoint & {
  id: string;
  localDate: string;
  timezone: string;
  releaseId: string;
  completed: boolean;
};

export async function findLesson(
  database: NodePgDatabase,
  userId: string,
  key: { date: string } | { id: string },
) {
  const {
    rows: [lesson],
  } = await database.execute<Lesson>(sql`
    select id, to_char(local_date, 'YYYY-MM-DD') as "localDate", timezone,
      release_id as "releaseId", completed_at is not null as completed,
      coalesce(current_section, 'warmup') as section, checkpoint_revision as revision
    from unwash.lesson_instances
    where user_id = ${userId} and ${'date' in key ? sql`local_date = ${key.date}::date` : sql`id = ${key.id}`}
  `);
  return lesson;
}

export async function getLessonSession(
  database: NodePgDatabase,
  userId: string,
  lessonId: string,
) {
  return database.transaction(
    async (tx) => {
      const account = await loadLearningAccount(tx, userId);
      const lesson = await findLesson(tx, userId, { id: lessonId });
      if (!lesson) throw new TRPCError({ code: 'NOT_FOUND' });
      const { rows: items } = await tx.execute<{
        characterId: string;
        position: number;
      }>(sql`
      select character_id as "characterId", position from unwash.lesson_items as item
      where lesson_id = ${lesson.id} and not exists (
        select from unwash.learning_events as event
        where event.lesson_id = item.lesson_id and event.character_id = item.character_id
          and event.kind = 'marked_already_known'
      ) order by position
    `);
      const warmup = lesson.completed
        ? []
        : await getWarmup(tx, lesson.id, account.trackId);
      const cards =
        !lesson.completed &&
        (lesson.section === 'learn' || lesson.section === 'review')
          ? await getTeachingCards(
              tx,
              lesson.releaseId,
              items.map(({ characterId }) => characterId),
            )
          : [];
      return {
        action: 'lesson' as const,
        lesson,
        items,
        warmup,
        teaching: lesson.section === 'learn' ? cards : [],
        review:
          lesson.section === 'review'
            ? cards.map(
                ({ characterId, glyph, gloss, pinyin, zhuyin, audioKey }) => ({
                  characterId,
                  glyph,
                  gloss,
                  pinyin,
                  zhuyin,
                  audioKey,
                }),
              )
            : [],
        track: account.profile.track,
        pronunciation: account.profile.pronunciation,
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
