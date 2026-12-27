import { expect, it } from 'vitest';
import {
  readingGroups,
  readingSegments,
  type ReadingSentence,
} from './reading-spans';

it('maps code point spans around punctuation and keeps repeated occurrences distinct', () => {
  const sentence: ReadingSentence = {
    id: 'fixture',
    text: '「𠮷、車車。」',
    spans: [
      { start: 1, end: 2, characterId: 'supplementary' },
      { start: 3, end: 4, characterId: 'train' },
      { start: 4, end: 5, characterId: 'train' },
    ],
  };
  const segments = readingSegments(sentence);
  expect(segments.map(({ text }) => text)).toEqual([
    '「',
    '𠮷',
    '、',
    '車',
    '車',
    '。」',
  ]);
  expect(segments.map(({ text }) => text).join('')).toBe(sentence.text);
  expect(
    readingGroups(sentence).map((group) =>
      group.map(({ text }) => text).join(''),
    ),
  ).toEqual(['「', '𠮷、', '車', '車。」']);
  expect(
    segments
      .filter(({ span }) => span)
      .map(({ start, span }) => [start, span?.characterId]),
  ).toEqual([
    [1, 'supplementary'],
    [3, 'train'],
    [4, 'train'],
  ]);
});
