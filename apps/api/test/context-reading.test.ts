import { expect, it } from 'vitest';
import { selectReadingSentences } from '../src/context-reading';

type Sentence = Parameters<typeof selectReadingSentences>[0][number];

function line(
  id: string,
  characters: string[],
  prerequisiteIds: string[] = [],
): Sentence {
  return {
    id,
    purpose: 'lesson',
    level: 'hsk-1',
    text: characters.join(''),
    prerequisiteIds,
    sourceId: 'fixture',
    spans: characters.map((characterId, start) => ({
      characterId,
      readingId: characterId,
      start,
      end: start + 1,
      surface: characterId,
    })),
  };
}

it('chooses up to three allowed lesson sentences and favors coverage of the new bundle', () => {
  const input = [
    line('a', ['甲', '丙']),
    line('b', ['甲']),
    line('c', ['乙', '丁']),
    line('d', ['甲', '乙', '丙'], ['戊']),
    { ...line('e', ['甲', '乙']), purpose: 'placement' as const },
    line('f', ['乙']),
    line('g', ['丙']),
    line('h', ['甲']),
  ];
  const active = new Set(['甲', '乙']);
  expect(
    selectReadingSentences(input, active, new Set(['丙'])).map(({ id }) => id),
  ).toEqual(['a', 'b', 'f']);
  expect(
    selectReadingSentences(input, new Set(), new Set(['甲', '乙', '丙'])),
  ).toEqual([]);
  expect(
    selectReadingSentences([line('gap', ['甲', '丙'])], active, new Set()),
  ).toEqual([]);
});

it('fills sentences with characters from the current level that were not checked yet', () => {
  const input = [
    line('a', ['甲', '丙']),
    line('b', ['甲', '丁', '戊']),
    line('c', ['甲', '丁']),
    line('d', ['甲', '己']),
    line('e', ['甲', '丁', '戊', '庚']),
  ];
  const known = new Set(['丙', '丁', '戊', '己']);
  // 丙 was already read, and 庚 has not been taught.
  expect(
    selectReadingSentences(
      input,
      new Set(['甲']),
      known,
      new Set(['丁', '戊', '己']),
    ).map(({ id }) => id),
  ).toEqual(['a', 'b', 'd']);
});
