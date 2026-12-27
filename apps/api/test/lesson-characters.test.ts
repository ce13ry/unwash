import { expect, it } from 'vitest';
import { starterSentences } from '../scripts/curriculum/hsk-starter-sentences';
import {
  chooseLessonCharacters,
  chooseMixedLesson,
} from '../src/lesson-characters';

const list = (glyphs: string) =>
  [...glyphs].map((glyph) => ({ id: glyph, glyph }));
const line = (text: string, purpose = 'lesson') => ({
  id: text,
  purpose,
  prerequisiteIds: [],
  spans: [...text].map((characterId) => ({ characterId })),
});
function choose(
  queue: string,
  texts: string[],
  options: Partial<Parameters<typeof chooseLessonCharacters>[0]> = {},
) {
  return chooseLessonCharacters({
    candidates: list(queue),
    sentences: texts.map((text) => line(text)),
    known: new Set(),
    slots: 5,
    rankOf: () => 1,
    ...options,
  })
    .map(({ glyph }) => glyph)
    .join('');
}

it('looks ahead in the goal for characters that form a sentence', () => {
  expect(choose('钱一天今八星期', ['今天星期一'])).toBe('今天星期一');
});

it('builds on characters the learner already knows', () => {
  expect(choose('钱八天', ['今天'], { known: new Set(['今']), slots: 1 })).toBe(
    '天',
  );
});

it('keeps queue order when no sentence fits, and ignores word drills', () => {
  expect(choose('钱八天今', [], { slots: 2 })).toBe('钱八');
  expect(choose('钱八天今', ['今天'], { slots: 1 })).toBe('钱');
  expect(
    choose('钱八天今', [], {
      slots: 2,
      sentences: [line('今天', 'recognition')],
    }),
  ).toBe('钱八');
});

it('takes sent-back characters first, whatever their goal', () => {
  expect(
    choose('今天书', ['今天'], {
      slots: 3,
      rankOf: (id) => (id === '书' ? 9 : 1),
      sentBack: (id) => id === '书',
    }),
  ).toBe('书今天');
});

it('borrows at most two common characters from later goals', () => {
  const rankOf = (id: string) => ('鱼肉瓜'.includes(id) ? 1 : 2);
  expect(choose('鱼肉瓜我吃书', ['我吃鱼'], { slots: 3, rankOf })).toBe(
    '我吃鱼',
  );
  expect(choose('鱼肉瓜我吃书', ['鱼书'], { slots: 2, rankOf })).toBe('鱼肉');
  expect(choose('鱼肉瓜我要吃', ['我要吃鱼'], { slots: 4, rankOf })).toBe(
    '鱼肉瓜我',
  );
  // A replacement counts what the lesson has borrowed already.
  expect(
    choose('肉瓜很', ['肉很'], {
      slots: 2,
      rankOf,
      active: list('我吃鱼'),
    }),
  ).toBe('肉瓜');
});

it('replaces a character with one that suits the rest of the lesson', () => {
  expect(choose('钱八期', ['星期'], { slots: 1, active: list('星') })).toBe(
    '期',
  );
});

it('gives spare slots to characters that few sentences use', () => {
  expect(choose('一二三四五', ['一', '二', '三', '四'], { slots: 4 })).toBe(
    '一二三五',
  );
});

it('returns every remaining character when the queue is short', () => {
  expect(choose('今天', ['今天'])).toBe('今天');
  expect(choose('', [])).toBe('');
});

const goal = '鱼肉瓜茶菜饭酒汤';
const core = '而且与之或则';
function mix(
  queue: string,
  slots: number,
  options: Partial<Parameters<typeof chooseMixedLesson>[0]> = {},
) {
  return chooseMixedLesson({
    candidates: list(queue),
    sentences: [],
    known: new Set(),
    slots,
    rankOf: (id) => (core.includes(id) ? 101 : 1),
    isCore: (id) => core.includes(id),
    ...options,
  })
    .map(({ glyph }) => glyph)
    .join('');
}

it('mixes core characters into every lesson size', () => {
  const counts = [5, 6, 7, 8, 9, 10].map(
    (slots) =>
      [...mix(goal + core, slots)].filter((g) => core.includes(g)).length,
  );
  expect(counts).toEqual([2, 2, 3, 3, 3, 4]);
  expect(mix(goal + core, 7)).toBe('鱼肉瓜茶而且与');
});

it('fills the lesson from either side when the other runs short', () => {
  expect(mix('鱼' + core, 7)).toBe('鱼而且与之或则');
  expect(mix(goal + '而', 7)).toBe('鱼肉瓜茶菜饭而');
  expect(mix(core, 5)).toBe('而且与之或');
  expect(mix(goal, 5)).toBe('鱼肉瓜茶菜');
});

it('restores the split when replacing one character', () => {
  expect(mix('酒汤或则', 1, { active: list('鱼肉瓜茶而且') })).toBe('或');
  expect(mix('酒汤或则', 1, { active: list('鱼肉瓜而且与') })).toBe('酒');
});

it('gives sent-back characters every slot they need', () => {
  expect(mix(goal + core, 5, { sentBack: (id) => goal.includes(id) })).toBe(
    '鱼肉瓜茶菜',
  );
});

it('counts a borrowed everyday character as core', () => {
  const isCore = (id: string) => '我吃而且与'.includes(id);
  const lesson = mix('鱼肉瓜茶菜我吃而且与', 7, {
    sentences: [line('我吃鱼')],
    rankOf: (id) => (isCore(id) ? 101 : 1),
    isCore,
  });
  expect(lesson).toContain('我吃');
  expect([...lesson].filter(isCore)).toHaveLength(3);
});

it('drops the split when a beginner would have less to read', () => {
  expect(mix('鱼肉瓜茶菜而且', 5, { sentences: [line('鱼肉瓜茶菜')] })).toBe(
    '鱼肉瓜茶菜',
  );
});

it('keeps starter sentences short and distinct', () => {
  expect(new Set(starterSentences).size).toBe(starterSentences.length);
  for (const text of starterSentences)
    expect(text).toMatch(/^[\p{Script=Han}，]{2,10}[。？]$/u);
});
