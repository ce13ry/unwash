import { expect, it } from 'vitest';
import { nextCard, removeCard, startCycle } from './practice-cycle';

function seeded(seed: number) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}
const deck = (count: number) =>
  Array.from({ length: count }, (_, index) => 'card-' + index);

it.each([1, 2, 3, 10, 300])(
  'shows each of %i cards once per cycle without an immediate repeat',
  (count) => {
    const ids = deck(count);
    for (let seed = 1; seed <= 30; seed += 1) {
      const random = seeded(seed);
      let cycle = startCycle(ids, random);
      let previous: string | undefined;
      for (let round = 0; round < 3; round += 1) {
        const seen = new Set<string>();
        for (let card = 0; card < count; card += 1) {
          const current = cycle.remaining[0]!;
          if (count > 1) expect(current).not.toBe(previous);
          seen.add(current);
          previous = current;
          cycle = nextCard(cycle, random);
        }
        expect(seen.size).toBe(count);
      }
    }
  },
);

it('gives a different order to different sessions', () => {
  const orders = [1, 2, 3].map((seed) =>
    startCycle(deck(10), seeded(seed)).remaining.join(),
  );
  expect(new Set(orders).size).toBe(3);
});

it('drops a sent back card from this and later cycles', () => {
  const random = seeded(7);
  let cycle = startCycle(deck(4), random);
  const removed = cycle.remaining[0]!;
  cycle = removeCard(cycle, random);
  for (let card = 0; card < 9; card += 1) {
    expect(cycle.remaining).not.toContain(removed);
    cycle = nextCard(cycle, random);
  }
  expect(cycle.ids).toHaveLength(3);
});

it('handles removing the last card of a cycle and the only card', () => {
  const random = seeded(3);
  let cycle = nextCard(startCycle(deck(2), random), random);
  cycle = removeCard(cycle, random);
  expect(cycle.remaining).toEqual(cycle.ids);
  expect(cycle.ids).toHaveLength(1);
  expect(removeCard(cycle, random)).toEqual({ ids: [], remaining: [] });
  expect(startCycle([], random).remaining).toEqual([]);
});
