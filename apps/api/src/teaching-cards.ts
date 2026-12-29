import { z } from 'zod';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import { commonWords, traditionalCommonWords } from './common-words';
import { approvedReadingAudio } from './reviewed-reading';
import { loadSnapshot } from './release-snapshot';

const teachingContent = releaseFilesSchema
  .pick({
    characters: true,
    readings: true,
    compounds: true,
    audio: true,
  })
  .extend({
    release: z
      .object({ intent: z.string(), trackCode: z.string().optional() })
      .optional(),
  })
  .strip();

export function buildTeachingCards(snapshot: unknown, characterIds: string[]) {
  const { characters, readings, compounds, audio, release } =
    teachingContent.parse(snapshot);
  const byCharacter = new Map(
    characters.map((character) => [character.id, character]),
  );
  const byReading = new Map(readings.map((reading) => [reading.id, reading]));
  const byAudio = new Map(audio.map((asset) => [asset.id, asset]));
  // Many glyphs are shared by both scripts, so each track has its own list.
  const familiarWords =
    release?.trackCode === 'mandarin-simplified'
      ? commonWords
      : release?.trackCode === 'mandarin-traditional'
        ? traditionalCommonWords
        : new Map<string, never>();
  return characterIds.map((characterId) => {
    const character = byCharacter.get(characterId);
    const reading = character && byReading.get(character.primaryReadingId);
    if (!character || !reading || reading.characterId !== characterId)
      throw new Error(
        'Teaching card is missing its pinned character or reading.',
      );
    const familiar = familiarWords.get(character.glyph);
    return {
      characterId,
      glyph: character.glyph,
      gloss: character.gloss,
      pinyin: reading.pinyin,
      zhuyin: reading.zhuyin,
      audioKey: approvedReadingAudio(
        character.glyph,
        reading,
        byAudio,
        release?.intent === 'preview',
      ),
      compounds:
        familiar?.map(({ id, text, pinyin, zhuyin, gloss }) => ({
          id,
          text,
          pinyin,
          zhuyin,
          gloss,
        })) ??
        compounds
          .flatMap(({ id, text, pinyin, zhuyin, gloss, cards }) => {
            const link = cards.find((card) => card.characterId === characterId);
            return link
              ? [{ id, text, pinyin, zhuyin, gloss, order: link.order }]
              : [];
          })
          .sort((a, b) => a.order - b.order)
          .map(({ id, text, pinyin, zhuyin, gloss }) => ({
            id,
            text,
            pinyin,
            zhuyin,
            gloss: gloss ?? null,
          })),
    };
  });
}

export async function getTeachingCards(
  database: NodePgDatabase,
  releaseId: string,
  characterIds: string[],
) {
  if (!characterIds.length) return [];
  return buildTeachingCards(
    await loadSnapshot(database, releaseId),
    characterIds,
  );
}

export const teachingCharacterId =
  releaseFilesSchema.shape.characters.element.shape.id;
