import { expect, it } from 'vitest';
import { passReducer, startPass, type PracticeResult } from './practice-pass';

const answer = (state: typeof startPass, result: PracticeResult) =>
  passReducer(passReducer(state, 'reveal'), result);

it.each([1, 5, 10])(
  'visits each of %i cards once whatever the answers',
  (count) => {
    for (const results of [
      ['missed'],
      ['got_it'],
      ['missed', 'got_it'],
    ] as const) {
      let state = startPass;
      const visited = [];
      while (state.answers.length < count) {
        visited.push(state.answers.length);
        state = answer(state, results[visited.length % results.length]!);
      }
      expect(visited).toEqual(Array.from({ length: count }, (_, i) => i));
      const again = passReducer(state, 'restart');
      expect(again).toEqual({ ...startPass, turn: count + 1 });
    }
  },
);

it('requires a reveal before an answer and ignores repeated input', () => {
  expect(passReducer(startPass, 'missed')).toBe(startPass);
  expect(passReducer(startPass, 'got_it')).toBe(startPass);
  const revealed = passReducer(startPass, 'reveal');
  expect(passReducer(revealed, 'reveal')).toBe(revealed);
  const answered = passReducer(revealed, 'got_it');
  expect(passReducer(answered, 'got_it')).toBe(answered);
});
