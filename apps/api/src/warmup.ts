import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import { approvedReadingAudio } from './reviewed-reading';
import { releaseContent } from './release-content';
import { loadSnapshot } from './release-snapshot';

const characterIds = releaseFilesSchema.shape.characters.element.shape.id;
export const requeueInput = z
  .array(characterIds)
  .max(10_000)
  .transform((ids) => [...new Set(ids)].sort())
  .optional();

type WarmupItem = {
  characterId: string;
  releaseId: string;
  eventId: string;
};

const warmupRelease = z.object({
  release: z.object({ intent: z.string() }).optional(),
});

export async function initializeWarmup(
  database: NodePgDatabase,
  userId: string,
  lessonId: string,
) {
  // Select by the target lesson's stored calendar date. The newest learning event
  // wins when a character appears in both days.
  await database.execute(sql`
    insert into unwash.lesson_warmups (lesson_id, items)
    select target.id, coalesce(recent.items, '[]'::jsonb)
    from unwash.lesson_instances as target
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
        'characterId', history.character_id, 'releaseId', history.release_id, 'eventId', history.id::text
      ) order by history.local_date desc, history.id) as items
      from (
        select distinct on (event.character_id) event.character_id, event.id, prior.local_date, prior.release_id
        from unwash.lesson_instances as prior
        join unwash.learning_events as event on event.lesson_id = prior.id
          and event.kind in ('character_learned', 'marked_already_known')
        join unwash.user_characters as character on character.user_id = target.user_id
          and character.track_id = target.track_id and character.character_id = event.character_id
          and character.state = 'learned'
        where prior.user_id = target.user_id and prior.track_id = target.track_id
          and prior.local_date between target.local_date - 2 and target.local_date - 1
        order by event.character_id, prior.local_date desc, event.id desc
      ) as history
    ) as recent
    where target.id = ${lessonId} and target.user_id = ${userId}
      and not exists (select from unwash.lesson_warmups where lesson_id = target.id)
    on conflict (lesson_id) do nothing
  `);
}

async function warmupItems(database: NodePgDatabase, lessonId: string) {
  const {
    rows: [snapshot],
  } = await database.execute<{ items: WarmupItem[] }>(sql`
    select items from unwash.lesson_warmups where lesson_id = ${lessonId}
  `);
  return snapshot?.items ?? [];
}

export async function getWarmup(
  database: NodePgDatabase,
  lessonId: string,
  trackId: string,
) {
  const items = await warmupItems(database, lessonId);
  if (!items.length) return [];
  const releaseIds = [...new Set(items.map(({ releaseId }) => releaseId))];
  const { rows: releases } = await database.execute<{
    id: string;
  }>(sql`
    select id from unwash.curriculum_releases
    where track_id = ${trackId} and id in (${sql.join(
      releaseIds.map((id) => sql`${id}`),
      sql`, `,
    )})
  `);
  const loaded = await Promise.all(
    releases.map(async ({ id }) => ({
      id,
      snapshot: await loadSnapshot(database, id),
    })),
  );
  const content = new Map(
    loaded.map(({ id, snapshot }) => {
      const { release } = warmupRelease.parse(snapshot);
      const characters = releaseContent.characters.parse(snapshot);
      const readings = releaseContent.readings.parse(snapshot);
      const audio = releaseContent.audio.parse(snapshot);
      return [
        id,
        {
          characters: new Map(characters.map((entry) => [entry.id, entry])),
          readings: new Map(readings.map((entry) => [entry.id, entry])),
          audio: new Map(audio.map((entry) => [entry.id, entry])),
          preview: release?.intent === 'preview',
        },
      ];
    }),
  );
  const { rows: queued } = await database.execute<{ character_id: string }>(sql`
    select character_id from unwash.learning_events
    where lesson_id = ${lessonId} and kind = 'character_requeued' and reason is null
  `);
  const requeued = new Set(queued.map(({ character_id }) => character_id));
  return items.map(({ characterId, releaseId }) => {
    const source = content.get(releaseId);
    const character = source?.characters.get(characterId);
    const reading =
      character && source?.readings.get(character.primaryReadingId);
    if (!source || !character || !reading)
      throw new Error('Warmup item is missing from its pinned release.');
    return {
      characterId,
      glyph: character.glyph,
      gloss: character.gloss,
      pinyin: reading.pinyin,
      zhuyin: reading.zhuyin,
      audioKey: approvedReadingAudio(
        character.glyph,
        reading,
        source.audio,
        source.preview,
      ),
      requeued: requeued.has(characterId),
    };
  });
}

export async function sendWarmupItemsBack(
  database: NodePgDatabase,
  {
    userId,
    trackId,
    lessonId,
    selected,
  }: {
    userId: string;
    trackId: string;
    lessonId: string;
    selected: string[];
  },
) {
  if (!selected.length) return;
  const selection = new Set(selected);
  const items = (await warmupItems(database, lessonId)).filter(
    ({ characterId }) => selection.has(characterId),
  );
  if (items.length !== selection.size) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'INVALID_WARMUP_SELECTION',
    });
  }

  // Only an inserted event effects a re-queue. A rewind or retry cannot add a
  // second event, and an older warmup cannot undo a more recent learning event.
  await database.execute(sql`
    with added as (
      insert into unwash.learning_events (lesson_id, character_id, kind)
      select ${lessonId}, character.character_id, 'character_requeued'
      from jsonb_to_recordset(${JSON.stringify(items)}::jsonb) as chosen("characterId" text, "eventId" bigint)
      join unwash.user_characters as character on character.user_id = ${userId}
        and character.track_id = ${trackId} and character.character_id = chosen."characterId"
        and character.state = 'learned'
      where not exists (
        select from unwash.learning_events as event
        join unwash.lesson_instances as lesson on lesson.id = event.lesson_id
        where lesson.user_id = ${userId} and lesson.track_id = ${trackId}
          and event.character_id = chosen."characterId" and event.id > chosen."eventId"
          and event.kind in ('character_learned', 'marked_already_known')
      )
      on conflict (lesson_id, character_id, kind, reason) do nothing
      returning character_id
    )
    update unwash.user_characters as character set state = 'queued', queue_priority = 1
    from added where character.user_id = ${userId}
      and character.track_id = ${trackId} and character.character_id = added.character_id
  `);
}
