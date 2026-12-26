type Cycle = { ids: string[]; remaining: string[] };
type Random = () => number;

export function shuffle<Item>(items: Item[], random: Random, previous?: Item) {
  const order = [...items];
  for (let index = order.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [order[index], order[other]] = [order[other]!, order[index]!];
  }
  // The card that ended one round must not also open the next.
  if (order.length > 1 && order[0] === previous) {
    const other = 1 + Math.floor(random() * (order.length - 1));
    [order[0], order[other]] = [order[other]!, order[0]!];
  }
  return order;
}

/** The current card is `remaining[0]`. */
export function startCycle(ids: string[], random: Random): Cycle {
  return { ids, remaining: shuffle(ids, random) };
}

export function nextCard({ ids, remaining }: Cycle, random: Random): Cycle {
  const [current, ...rest] = remaining;
  return { ids, remaining: rest.length ? rest : shuffle(ids, random, current) };
}

/** Drops the current card for good and moves on. */
export function removeCard({ ids, remaining }: Cycle, random: Random): Cycle {
  const [current, ...rest] = remaining;
  const kept = ids.filter((id) => id !== current);
  return { ids: kept, remaining: rest.length ? rest : shuffle(kept, random) };
}
