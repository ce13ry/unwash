import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { compileRelease } from '../scripts/curriculum/compile';
import {
  findReadingGaps,
  simulateLessons,
} from '../scripts/curriculum/reading-coverage';

type Snapshot = Parameters<typeof simulateLessons>[0];

const character = (id: string, level: string, rank: number) => ({
  id,
  glyph: id,
  level,
  rank,
});
const sentence = (id: string, ids: string[]) => ({
  id,
  text: ids.join(''),
  level: 'one',
  purpose: 'lesson' as const,
  prerequisiteIds: [],
  sourceId: 'test',
  spans: ids.map((characterId, start) => ({
    start,
    end: start + 1,
    surface: characterId,
    characterId,
    readingId: characterId,
  })),
});
const snapshot = {
  levels: [
    { code: 'one', ordinal: 1 },
    { code: 'two', ordinal: 2 },
  ],
  characters: [
    character('甲', 'one', 1),
    character('乙', 'one', 2),
    character('丙', 'one', 3),
    character('丁', 'two', 4),
  ],
  milestones: [
    { id: 'goal', minLevel: 'one', maxLevel: 'two', characterIds: ['丙'] },
  ],
  sentences: [sentence('a', ['丙']), sentence('b', ['甲', '丁'])],
} as unknown as Snapshot;
const glyphs = (lessons: ReturnType<typeof simulateLessons>) =>
  lessons.map((lesson) => lesson.glyphs);

it('draws milestone characters first, then ones that form sentences', () => {
  expect(
    glyphs(simulateLessons(snapshot, { start: 1, target: 2, pace: 2 })),
  ).toEqual(['丙甲', '丁乙']);
});

it('ignores a milestone that does not fit inside the learner’s range', () => {
  expect(
    glyphs(simulateLessons(snapshot, { start: 1, target: 1, pace: 2 })),
  ).toEqual(['丙甲', '乙']);
});

it('counts characters below the starting level as readable', () => {
  expect(
    simulateLessons(snapshot, { start: 2, target: 2, pace: 5 }),
  ).toMatchObject([{ glyphs: '丁', sentences: ['b'] }]);
});

it('replaces an Already Know character with one that can be read', () => {
  expect(
    simulateLessons(snapshot, {
      start: 1,
      target: 2,
      pace: 1,
      alreadyKnows: (id) => id === '甲',
    }),
  ).toMatchObject([
    { glyphs: '丙', sentences: ['a'] },
    { glyphs: '丁', sentences: ['b'] },
    { glyphs: '乙', sentences: [] },
  ]);
});

it('reports lessons below the minimum with the learners they affect', () => {
  const gaps = findReadingGaps(snapshot, 1);
  expect(gaps.every(({ found }) => found === 0)).toBe(true);
  expect(gaps).toContainEqual(
    expect.objectContaining({ start: 1, target: 1, known: 'most', found: 0 }),
  );
  expect(findReadingGaps(snapshot, 0)).toEqual([]);
});

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const draft = compileRelease(
  root,
  join(root, 'releases', 'mandarin-simplified', 'transit-v2'),
);

it('gives every simulated learner three sentences per lesson in the transit-v2 draft', async () => {
  const { snapshot } = await draft;
  expect(findReadingGaps(snapshot, 3)).toEqual([]);
});

it('gives every character in the transit-v2 draft an example word', async () => {
  const { snapshot } = await draft;
  const taught = new Set(
    snapshot.compounds.flatMap(({ cards }) =>
      cards.map(({ characterId }) => characterId),
    ),
  );
  expect(
    snapshot.characters
      .filter(({ id }) => !taught.has(id))
      .map(({ glyph }) => glyph),
  ).toEqual([]);
});

it('gives both goal orders a readable path through the preview and the family meals batch', async () => {
  const { snapshot } = await compileRelease(
    root,
    join(root, 'releases', 'mandarin-simplified', 'reading-goals-preview-v1'),
  );
  const family = 'read-family-messages';
  const transit = 'read-transit-signs';
  const learner = { start: 1, target: 2, pace: 5 };
  expect(
    simulateLessons(snapshot, { ...learner, ranking: [family, transit] })[0]
      ?.glyphs,
  ).toBe('我到了吃饭');
  expect(
    simulateLessons(snapshot, { ...learner, ranking: [transit, family] })[0]
      ?.glyphs,
  ).toBe('车到了吃饭');
  expect(findReadingGaps(snapshot, 3)).toEqual([]);
});
