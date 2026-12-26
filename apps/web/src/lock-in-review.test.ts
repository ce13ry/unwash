import { describe, expect, it } from 'vitest';
import { reviewReducer, startReview } from './lock-in-review';

const answer = (
  state: ReturnType<typeof startReview>,
  rating: 'missed' | 'got_it',
) => reviewReducer(reviewReducer(state, 'reveal'), rating);

describe('Lock-In Review', () => {
  it('keeps an empty review terminal and requires a reveal before rating', () => {
    const empty = startReview(0);
    const initial = startReview(1);
    for (const action of ['reveal', 'missed', 'got_it'] as const) {
      expect(reviewReducer(empty, action)).toBe(empty);
    }
    expect(reviewReducer(initial, 'missed')).toBe(initial);
    expect(reviewReducer(initial, 'got_it')).toBe(initial);
  });

  it('requires three successes on one card despite repeated misses and duplicate ratings', () => {
    let state = startReview(1);
    for (let passes = 0; passes < 3; passes += 1) {
      for (let misses = 0; misses < 5; misses += 1) {
        state = answer(state, 'missed');
        expect(state.queue).toEqual([{ index: 0, passes }]);
      }
      state = answer(state, 'got_it');
      expect(reviewReducer(state, 'got_it')).toBe(state);
    }
    expect(state.queue).toEqual([]);
  });

  it.each([1, 2, 3])(
    'checks every reachable answer state of a %i-card queue',
    (count) => {
      const frontier = [startReview(count)];
      const visited = new Set<string>();
      while (frontier.length) {
        const state = frontier.pop()!;
        const key = JSON.stringify(state.queue);
        if (visited.has(key)) continue;
        visited.add(key);
        const [current, ...waiting] = state.queue;
        if (!current) continue;

        const revealed = reviewReducer(state, 'reveal');
        expect(revealed.queue).toBe(state.queue);
        expect(reviewReducer(revealed, 'reveal')).toBe(revealed);

        for (const action of ['missed', 'got_it'] as const) {
          const next = reviewReducer(revealed, action);
          expect(next.revealed).toBe(false);
          expect(next.turn).toBe(state.turn + 1);
          expect(next.queue.slice(0, waiting.length)).toEqual(waiting);
          if (action === 'got_it' && current.passes === 2) {
            expect(next.queue).toEqual(waiting);
          } else {
            expect(next.queue).toHaveLength(state.queue.length);
            expect(next.queue.at(-1)).toEqual({
              index: current.index,
              passes: current.passes + Number(action === 'got_it'),
            });
          }
          frontier.push(next);
        }
      }
      expect(visited.size).toBeGreaterThan(3);
    },
  );

  it.each([5, 10])('gives each of %i cards one turn per round', (count) => {
    let state = startReview(count);
    for (let round = 0; round < 3; round += 1) {
      for (let index = 0; index < count; index += 1) {
        expect(state.queue[0]).toEqual({ index, passes: round });
        state = answer(state, 'got_it');
      }
    }
    expect(state.queue).toEqual([]);
  });
});
