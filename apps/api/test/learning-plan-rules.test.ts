import { expect, test } from 'vitest';
import {
  hskMilestones,
  minMilestoneCharacters,
} from '../scripts/curriculum/hsk-milestone-content';
import {
  easiestFirst,
  eligibleMilestones,
  knownThrough,
  targetLevels,
} from '../src/learning-plan-rules';

const levels = [1, 2, 3, 4, 5, 6].map((ordinal) => ({ ordinal }));

test('offers only targets above the start until the highest level', () => {
  expect(targetLevels(levels, { ordinal: 2 })).toEqual(levels.slice(2));
  expect(targetLevels(levels, { ordinal: 6 })).toEqual([{ ordinal: 6 }]);
});

test('has preview milestones for every range a learner can choose', () => {
  const milestones = hskMilestones.map(({ levels: [min, max] }) => ({
    min,
    max,
  }));
  for (const start of levels)
    for (const target of targetLevels(levels, start)) {
      const { length } = eligibleMilestones(
        milestones,
        start.ordinal,
        target.ordinal,
      );
      // The shared preview adds two more for HSK 1–2.
      expect(length).toBeGreaterThanOrEqual(start.ordinal === 1 ? 1 : 2);
    }
});

test('asks for enough distinct characters to support each claimed ability', () => {
  for (const { id, glyphs } of hskMilestones)
    expect(new Set(glyphs).size, id).toBeGreaterThanOrEqual(
      minMilestoneCharacters,
    );
});

test('counts only a tested starting level as known', () => {
  expect(knownThrough(2, 3, true)).toBe(2);
  expect(knownThrough(2, 3, false)).toBe(1);
  // A possible beginner and the last level are still taught in full.
  expect(knownThrough(1, 2, true)).toBe(0);
  expect(knownThrough(6, 6, true)).toBe(5);
});

test('orders milestones by minimum level, maximum level, then ID', () => {
  const milestones = [
    { id: 'compare-reviews', min: 5, max: 6 },
    { id: 'read-signs', min: 1, max: 2 },
    { id: 'read-family', min: 1, max: 2 },
    { id: 'read-dates', min: 1, max: 1 },
  ];
  const before = [...milestones];
  expect(easiestFirst(milestones).map(({ id }) => id)).toEqual([
    'read-dates',
    'read-family',
    'read-signs',
    'compare-reviews',
  ]);
  expect(milestones).toEqual(before);
});
