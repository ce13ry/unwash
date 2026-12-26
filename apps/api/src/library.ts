import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import { applyOperation } from './database/idempotency';
import {
  loadLearningAccount,
  lockLearningAccount,
} from './onboarding-completion';
import { buildTeachingCards, teachingCharacterId } from './teaching-cards';

const pageSize = 50;
const compoundExamples = 3;
const cursor = z.tuple([
  z.number(),
  z.number(),
  z.string().max(200),
  teachingCharacterId,
]);
type SortKey = z.infer<typeof cursor>;

export const listLibraryInput = z.strictObject({
  sort: z.enum(['recent', 'level', 'reading']),
  milestoneId: z.string().max(64).optional(),
  level: z.string().max(64).optional(),
  reading: z.string().max(40).optional(),
  cursor: cursor.optional(),
});
export const sendBackInput = z.strictObject({
  operationId: z.uuidv7(),
  characterId: teachingCharacterId,
});

const libraryContent = z.object({
  characters: releaseFilesSchema.shape.characters,
  milestones: releaseFilesSchema.shape.milestones,
  levels: z.array(
    z.object({ code: z.string(), ordinal: z.int(), label: z.string() }),
  ),
});

function buildContent(snapshot: unknown) {
  const { characters, milestones, levels } = libraryContent.parse(snapshot);
  const byCode = new Map(levels.map((level) => [level.code, level]));
  const cards = buildTeachingCards(
    snapshot,
    characters.map(({ id }) => id),
  );
  return {
    levels: [...levels].sort((a, b) => a.ordinal - b.ordinal),
    milestones,
    entries: new Map(
      characters.map(({ id, level, rank }, index) => [
        id,
        {
          card: cards[index]!,
          level,
          ordinal: byCode.get(level)?.ordinal ?? 0,
          rank,
        },
      ]),
    ),
  };
}

// Releases are immutable, so parsed content stays valid for the life of the
// process. This keeps large snapshots from being fetched for every page.
const releases = new Map<string, ReturnType<typeof buildContent>>();
const maxCachedReleases = 4;

/** Teaching content for one release, by character. */
export async function loadContent(database: NodePgDatabase, releaseId: string) {
  const cached = releases.get(releaseId);
  if (cached) return cached;
  const {
    rows: [release],
  } = await database.execute<{ snapshot: unknown }>(sql`
    select snapshot from unwash.curriculum_releases where id = ${releaseId}
  `);
  const content = buildContent(release?.snapshot);
  if (releases.size >= maxCachedReleases)
    releases.delete(releases.keys().next().value!);
  releases.set(releaseId, content);
  return content;
}

async function readLibrary(database: NodePgDatabase, userId: string) {
  const { trackId, profile } = await loadLearningAccount(database, userId);
  const {
    rows: [head],
  } = await database.execute<{ id: string }>(sql`
    select release_id as id from unwash.active_curriculum_releases where track_id = ${trackId}
  `);
  const { rows: learned } = await database.execute<{ id: string }>(sql`
    select character_id as id from unwash.user_characters
    where user_id = ${userId} and track_id = ${trackId} and state = 'learned'
    order by character_id
  `);
  // Joined below instead of in SQL. With stale table statistics PostgreSQL
  // rescans this whole history once per learned character.
  const { rows: events } = await database.execute<{
    id: string;
    learnedOrder: number;
    releaseId: string;
  }>(sql`
    select event.character_id as id, event.id::float8 as "learnedOrder",
      lesson.release_id as "releaseId"
    from unwash.lesson_instances as lesson
    join unwash.learning_events as event on event.lesson_id = lesson.id
      and event.kind in ('character_learned', 'marked_already_known')
    where lesson.user_id = ${userId} and lesson.track_id = ${trackId}
    order by event.id
  `);
  const history = new Map(events.map((event) => [event.id, event]));
  const active = head ? await loadContent(database, head.id) : null;
  const entries = [];
  for (const { id } of learned) {
    const { learnedOrder = 0, releaseId } = history.get(id) ?? {};
    // A newer release may drop a character. Keep showing it from the release
    // it was learned in.
    const entry =
      active?.entries.get(id) ??
      (releaseId
        ? (await loadContent(database, releaseId)).entries.get(id)
        : undefined);
    if (entry) entries.push({ ...entry, id, learnedOrder });
  }
  return { profile, active, entries };
}

/** Compares readings without tones, spaces, or the ü/v spelling difference. */
export function plainReading(value: string) {
  return value
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\p{M}\s\dˉˊˇˋ˙'’]/gu, '')
    .replaceAll('v', 'u');
}

function compareKeys(a: SortKey, b: SortKey) {
  for (const [index, value] of a.entries()) {
    if (value !== b[index]) return value < b[index]! ? -1 : 1;
  }
  return 0;
}

export function listLibrary(
  database: NodePgDatabase,
  userId: string,
  input: z.infer<typeof listLibraryInput>,
) {
  return database.transaction(
    async (tx) => {
      const { profile, active, entries } = await readLibrary(tx, userId);
      const learned = new Set(entries.map(({ id }) => id));
      const inMilestone =
        input.milestoneId === undefined
          ? null
          : new Set(
              active?.milestones.find(({ id }) => id === input.milestoneId)
                ?.characterIds,
            );
      const reading = plainReading(input.reading ?? '');
      const matches = entries
        .filter(
          ({ id, level, card }) =>
            (!inMilestone || inMilestone.has(id)) &&
            (input.level === undefined || level === input.level) &&
            (plainReading(card.pinyin).startsWith(reading) ||
              plainReading(card.zhuyin).startsWith(reading)),
        )
        .map((entry) => {
          const text = entry.card[profile.pronunciation];
          const key: SortKey =
            input.sort === 'recent'
              ? [-entry.learnedOrder, entry.rank, '', entry.id]
              : input.sort === 'level'
                ? [entry.ordinal, entry.rank, '', entry.id]
                : [0, 0, plainReading(text) + ' ' + text, entry.id];
          return { entry, key };
        })
        .sort((a, b) => compareKeys(a.key, b.key));
      // Continue after the last key instead of an offset, so a character sent
      // back between pages cannot repeat or skip a row.
      const { cursor: after } = input;
      const rest = after
        ? matches.filter(({ key }) => compareKeys(key, after) > 0)
        : matches;
      const page = rest.slice(0, pageSize);
      const levels = new Set(entries.map(({ level }) => level));
      return {
        learned: entries.length,
        total: matches.length,
        items: page.map(({ entry: { card } }) => ({
          characterId: card.characterId,
          glyph: card.glyph,
          pinyin: card.pinyin,
          zhuyin: card.zhuyin,
          audioKey: card.audioKey,
          compounds: card.compounds
            .slice(0, compoundExamples)
            .map(({ id, text, pinyin, zhuyin }) => ({
              id,
              text,
              pinyin,
              zhuyin,
            })),
        })),
        nextCursor: rest.length > pageSize ? page.at(-1)!.key : null,
        filters: {
          levels: (active?.levels ?? [])
            .filter(({ code }) => levels.has(code))
            .map(({ code, label }) => ({ code, label })),
          milestones: (active?.milestones ?? [])
            .filter(({ characterIds }) =>
              characterIds.some((id) => learned.has(id)),
            )
            .map(({ id, goal }) => ({ id, goal })),
        },
        track: profile.track,
        pronunciation: profile.pronunciation,
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

export function getAllDeck(database: NodePgDatabase, userId: string) {
  return database.transaction(
    async (tx) => {
      const { profile, entries } = await readLibrary(tx, userId);
      return {
        cards: entries.map(
          ({
            card: { characterId, glyph, gloss, pinyin, zhuyin, audioKey },
          }) => ({ characterId, glyph, gloss, pinyin, zhuyin, audioKey }),
        ),
        track: profile.track,
        pronunciation: profile.pronunciation,
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

/** Moves learned characters to the front of the queue. Returns those that moved. */
export async function requeueLearned(
  database: NodePgDatabase,
  {
    userId,
    trackId,
    characterIds,
    operationId,
    source,
  }: {
    userId: string;
    trackId: string;
    characterIds: string[];
    operationId: string;
    source: 'library' | 'practice' | 'sunday';
  },
) {
  if (!characterIds.length) return [];
  const { rows } = await database.execute<{ id: string }>(sql`
    update unwash.user_characters set state = 'queued', queue_priority = 1
    where user_id = ${userId} and track_id = ${trackId}
      and character_id in ${characterIds} and state = 'learned'
    returning character_id as id
  `);
  const moved = rows.map(({ id }) => id);
  if (!moved.length) return [];
  await database.execute(sql`
    insert into unwash.character_requeues (user_id, operation_id, track_id, character_id, source)
    select ${userId}, ${operationId}, ${trackId}, id, ${source}
    from jsonb_array_elements_text(${JSON.stringify(moved)}::jsonb) as id
  `);
  return moved;
}

const receipt = z.strictObject({ characterId: teachingCharacterId });

export function sendBackToLearn(
  database: NodePgDatabase,
  userId: string,
  { operationId, characterId }: z.infer<typeof sendBackInput>,
) {
  return applyOperation(database, {
    userId,
    operationId,
    name: 'library.send_back_to_learn.v1',
    input: { characterId },
    parseResult: (value) => receipt.parse(value),
    async apply(tx) {
      const { trackId } = await lockLearningAccount(tx, userId);
      const moved = await requeueLearned(tx, {
        userId,
        trackId,
        characterIds: [characterId],
        operationId,
        source: 'library',
      });
      if (!moved.length)
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'CHARACTER_STATE_CONFLICT',
        });
      return { characterId };
    },
  });
}
