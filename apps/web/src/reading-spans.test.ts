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
      { start: 1, end: 2, characterId: 'supplementary', selectable: false },
      { start: 3, end: 4, characterId: 'train', selectable: true },
      { start: 4, end: 5, characterId: 'train', selectable: true },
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
      .filter(({ span }) => span?.selectable)
      .map(({ start, span }) => [start, span?.characterId]),
  ).toEqual([
    [3, 'train'],
    [4, 'train'],
  ]);
});
