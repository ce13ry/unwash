import { describe, expect, it } from 'vitest';
import { advanceReview, startReview } from './lock-in-review';

/** A repeatable random source. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}
const answer = (
  state: ReturnType<typeof startReview>,
  rating: 'missed' | 'got_it',
  random: () => number,
) => advanceReview(advanceReview(state, 'reveal', random), rating, random);

describe('Lock-In Review', () => {
  it('keeps an empty review terminal and requires a reveal before rating', () => {
    const empty = startReview(0, Math.random);
    const initial = startReview(1, Math.random);
    for (const action of ['reveal', 'missed', 'got_it'] as const)
      expect(advanceReview(empty, action, Math.random)).toBe(empty);
    expect(advanceReview(initial, 'missed', Math.random)).toBe(initial);
    expect(advanceReview(initial, 'got_it', Math.random)).toBe(initial);
  });

  it('requires three successes on one card despite repeated misses and duplicate ratings', () => {
    let state = startReview(1, Math.random);
    for (let passes = 0; passes < 3; passes += 1) {
      for (let misses = 0; misses < 5; misses += 1) {
        state = answer(state, 'missed', Math.random);
        expect(state.queue).toEqual([{ index: 0, passes }]);
      }
      state = answer(state, 'got_it', Math.random);
      expect(advanceReview(state, 'got_it', Math.random)).toBe(state);
    }
    expect(state.queue).toEqual([]);
  });

  it.each([2, 3, 5, 10])(
    'never repeats a card back to back while others of %i remain',
    (count) => {
      for (let seed = 1; seed <= 200; seed += 1) {
        const random = seeded(seed);
        let state = startReview(count, random);
        const passes = new Array<number>(count).fill(0);
        let previous: number | undefined;
        while (state.queue.length) {
          const { index } = state.queue[0]!;
          if (state.queue.length > 1) expect(index).not.toBe(previous);
          const rating = random() < 0.4 ? 'missed' : 'got_it';
          if (rating === 'got_it') passes[index]! += 1;
          previous = index;
          state = answer(state, rating, random);
        }
        expect(passes).toEqual(new Array(count).fill(3));
      }
    },
  );

  it.each([5, 10])(
    'shows each of %i cards once per round in a new order',
    (count) => {
      const orders = new Set<string>();
      const random = seeded(7);
      let state = startReview(count, random);
      for (let round = 0; round < 3; round += 1) {
        const order: number[] = [];
        for (let turn = 0; turn < count; turn += 1) {
          expect(state.queue[0]!.passes).toBe(round);
          order.push(state.queue[0]!.index);
          state = answer(state, 'got_it', random);
        }
        expect(new Set(order).size).toBe(count);
        orders.add(order.join());
      }
      expect(orders.size).toBe(3);
      expect(state.queue).toEqual([]);
    },
  );
});
