import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, expect, it } from 'vitest';
import {
  compileFiles,
  compileRelease,
  releaseDiff,
  type CompiledRelease,
} from '../scripts/curriculum/compile';
import { approvedTraditionalReleases } from '../scripts/curriculum/published';
import {
  toTraditional,
  traditionalEverydayWords,
  traditionalFiles,
} from '../scripts/curriculum/traditional';
import { simplifiedWords } from '../src/common-words';
import { traditionalWords } from '../src/common-words-traditional';
import { buildTeachingCards } from '../src/teaching-cards';
import levels from '../../../curriculum/levels.json';
import tracks from '../../../curriculum/tracks.json';
import { levelsSchema, tracksSchema } from '../scripts/curriculum/schemas';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
let source: CompiledRelease;
let stored: CompiledRelease;

beforeAll(async () => {
  [source, stored] = (await Promise.all(
    ['mandarin-simplified', 'mandarin-traditional'].map((track) =>
      compileRelease(root, join(root, 'releases', track, 'hsk-1-6-v3')),
    ),
  )) as [CompiledRelease, CompiledRelease];
}, 60_000);

it.each([
  ['头发', '頭髮'],
  ['皮肤发痒', '皮膚發癢'],
  ['出发', '出發'],
  ['尽快回复', '儘快回覆'],
  ['自制酸奶里加上果酱', '自製酸奶裡加上果醬'],
  ['里加', '里加'],
  ['别只顾', '別只顧'],
  ['皇后在后面', '皇后在後面'],
  ['干净', '乾淨'],
])('converts %s to %s', (simplified, traditional) => {
  expect(toTraditional(simplified)).toBe(traditional);
});

it('stores exactly what the converter produces, approved and complete', () => {
  const rebuilt = compileFiles(
    tracksSchema.parse(tracks),
    levelsSchema.parse(levels),
    traditionalFiles(source),
  );
  expect(rebuilt.hash).toBe(stored.hash);
  expect(stored.pending).toEqual([]);
  expect(traditionalEverydayWords(simplifiedWords)).toEqual(traditionalWords);
  const { approval } = approvedTraditionalReleases[0];
  expect(releaseDiff(stored)).toMatchObject({
    candidateHash: approval.candidateHash,
    reportHash: approval.reportHash,
    parentHash: null,
  });
});

it('keeps every lesson, goal and card of the Simplified course', () => {
  const ids = (rows: readonly { id: string }[]) => rows.map(({ id }) => id);
  const { snapshot } = stored;
  expect(ids(snapshot.sentences)).toEqual(ids(source.snapshot.sentences));
  expect(ids(snapshot.milestones)).toEqual(ids(source.snapshot.milestones));
  const kept = new Set(ids(snapshot.characters));
  // 着 and 著 are one character in Traditional. Everything else keeps its card.
  expect(
    source.snapshot.characters.filter(({ id }) => !kept.has(id)),
  ).toMatchObject([{ glyph: '著' }]);
  const media = new Set(ids(source.snapshot.audio));
  expect(snapshot.audio.every(({ id }) => media.has(id))).toBe(true);
});

it('gives each form of a split character its own card', () => {
  const cards = new Map(
    buildTeachingCards(
      stored.snapshot,
      stored.snapshot.characters.map(({ id }) => id),
    ).map((card) => [card.glyph, card]),
  );
  expect(cards.get('發')).toMatchObject({ pinyin: 'fā' });
  expect(cards.get('髮')).toMatchObject({ pinyin: 'fà', gloss: 'hair' });
  expect(cards.get('幹')).toMatchObject({ pinyin: 'gàn' });
  expect(cards.get('車')!.compounds.map(({ text }) => text)).toEqual([
    '汽車',
    '開車',
    '火車',
    '上車',
  ]);
  for (const { glyph, compounds } of cards.values()) {
    expect(compounds.length, glyph).toBeGreaterThan(0);
    for (const { text } of compounds) expect(text, glyph).toContain(glyph);
  }
});
