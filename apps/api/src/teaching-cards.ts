import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import { approvedReadingAudio } from './reviewed-reading';

const teachingContent = releaseFilesSchema
  .pick({
    characters: true,
    readings: true,
    compounds: true,
    sentences: true,
    audio: true,
  })
  .strip();

export function buildTeachingCards(snapshot: unknown, characterIds: string[]) {
  const { characters, readings, compounds, sentences, audio } =
    teachingContent.parse(snapshot);
  const byCharacter = new Map(
    characters.map((character) => [character.id, character]),
  );
  const byReading = new Map(readings.map((reading) => [reading.id, reading]));
  const byAudio = new Map(audio.map((asset) => [asset.id, asset]));
  return characterIds.map((characterId) => {
    const character = byCharacter.get(characterId);
    const reading = character && byReading.get(character.primaryReadingId);
    if (!character || !reading || reading.characterId !== characterId)
      throw new Error(
        'Teaching card is missing its pinned character or reading.',
      );
    return {
      characterId,
      glyph: character.glyph,
      gloss: character.gloss,
      pinyin: reading.pinyin,
      zhuyin: reading.zhuyin,
      audioKey: approvedReadingAudio(character.glyph, reading, byAudio),
      compounds: compounds
        .flatMap(({ id, text, pinyin, zhuyin, cards }) => {
          const link = cards.find((card) => card.characterId === characterId);
          return link ? [{ id, text, pinyin, zhuyin, order: link.order }] : [];
        })
        .sort((a, b) => a.order - b.order),
      example:
        sentences.find(
          ({ purpose, spans }) =>
            purpose === 'lesson' &&
            spans.some((span) => span.readingId === reading.id),
        )?.text ?? null,
    };
  });
}

export async function getTeachingCards(
  database: NodePgDatabase,
  releaseId: string,
  characterIds: string[],
) {
  if (!characterIds.length) return [];
  const {
    rows: [release],
  } = await database.execute<{ snapshot: unknown }>(sql`
    select snapshot from unwash.curriculum_releases where id = ${releaseId}
  `);
  return buildTeachingCards(release?.snapshot, characterIds);
}

export const teachingCharacterId =
  releaseFilesSchema.shape.characters.element.shape.id;
