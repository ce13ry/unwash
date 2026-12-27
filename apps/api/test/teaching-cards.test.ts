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
      // Only a preview release, which cannot be published, plays a pending clip.
      mismatched.release.intent = 'preview';
      expect(buildTeachingCards(mismatched, [character.id])[0]?.audioKey).toBe(
        'pronunciation/sha256/' + primary.audioId + '.mp3',
      );
      mismatched.audio.find(({ id }) => id === primary.audioId)!.review = {
        status: 'rejected',
        reviewer: 'fixture',
        reviewedAt: '2026-12-26T00:00:00Z',
        reason: 'Wrong tone.',
      };
      expect(
        buildTeachingCards(mismatched, [character.id])[0]?.audioKey,
      ).toBeNull();
    });

    it('gives each card translated words and no example sentence', () => {
      const [train] = buildTeachingCards(snapshot, ['han-8eca']);
      expect(train).not.toHaveProperty('example');
      expect(train?.compounds.map(({ text }) => text)).toEqual(
        track === 'mandarin-simplified'
          ? ['汽车', '开车', '火车', '上车']
          : snapshot.compounds
              .flatMap(({ text, cards }) =>
                cards
                  .filter(({ characterId }) => characterId === 'han-8eca')
                  .map(({ order }) => ({ text, order })),
              )
              .sort((a, b) => a.order - b.order)
              .map(({ text }) => text),
      );
      const cards = buildTeachingCards(
        snapshot,
        snapshot.characters.map(({ id }) => id),
      );
      if (track === 'mandarin-simplified')
        for (const { glyph, compounds } of cards) {
          expect(compounds, glyph).toHaveLength(4);
          expect(new Set(compounds.map(({ text }) => text)).size).toBe(4);
          for (const { text, pinyin, gloss } of compounds) {
            expect(text).toContain(glyph);
            expect(pinyin.split(' ')).toHaveLength([...text].length);
            expect(gloss).toBeTruthy();
          }
        }
      expect(cards.every(({ audioKey }) => audioKey !== null)).toBe(true);
    });
  },
);
