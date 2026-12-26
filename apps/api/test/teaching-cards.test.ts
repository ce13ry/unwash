import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { compileRelease } from '../scripts/curriculum/compile';
import { buildTeachingCards } from '../src/teaching-cards';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));

describe.each(['mandarin-simplified', 'mandarin-traditional'])(
  '%s teaching cards',
  (track) => {
    let snapshot: Awaited<ReturnType<typeof compileRelease>>['snapshot'];

    beforeAll(async () => {
      ({ snapshot } = await compileRelease(
        root,
        join(root, 'releases', track, 's04-transit-v1'),
      ));
    });

    it('uses the primary reading and only approvals for that reading', () => {
      const character = snapshot.characters.find(
        ({ id }) => id === 'han-884c',
      )!;
      const primary = snapshot.readings.find(
        ({ id }) => id === character.primaryReadingId,
      )!;
      const alternate = snapshot.readings.find(
        ({ id, characterId }) =>
          characterId === character.id && id !== primary.id,
      )!;
      const [card] = buildTeachingCards(snapshot, [character.id]);
      expect(card).toMatchObject({
        glyph: '行',
        pinyin: primary.pinyin,
        zhuyin: primary.zhuyin,
        audioKey: 'pronunciation/sha256/' + primary.audioId + '.mp3',
      });
      const mismatched = structuredClone(snapshot);
      mismatched.readings.find(({ id }) => id === primary.id)!.audioId =
        alternate.audioId;
      expect(
        buildTeachingCards(mismatched, [character.id])[0]?.audioKey,
      ).toBeNull();
      mismatched.readings.find(({ id }) => id === primary.id)!.audioId =
        primary.audioId;
      mismatched.audio.find(({ id }) => id === primary.audioId)!.review = {
        status: 'pending',
      };
      expect(
        buildTeachingCards(mismatched, [character.id])[0]?.audioKey,
      ).toBeNull();
    });

    it('projects compounds in card order and uses only curated optional examples', () => {
      const [train] = buildTeachingCards(snapshot, ['han-8eca']);
      expect(train?.example).toBeTruthy();
      expect(train?.compounds.length).toBeGreaterThan(1);
      const orders = train!.compounds.map(({ order }) => order);
      expect(orders).toEqual([...orders].sort((a, b) => a - b));
      const cards = buildTeachingCards(
        snapshot,
        snapshot.characters.map(({ id }) => id),
      );
      expect(cards.some(({ example }) => example === null)).toBe(true);
      expect(cards.every(({ audioKey }) => audioKey !== null)).toBe(true);
    });
  },
);
