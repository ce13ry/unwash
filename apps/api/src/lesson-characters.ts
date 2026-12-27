/** Everyday glue characters a lesson may borrow from later in the queue. */
const common = new Set(
  '我你您他她们們这這那哪什么麼是有在了的不没沒很也都就还還要会會能去来來到说說看吃喝好大小一点點子车車人个個吗嗎吧呢和给給',
);
const maxBorrowed = 2;
/** Enough for any one goal, while keeping the rest near the teaching order. */
const lookAhead = 40;
const wantedSentences = 3;

/** Three of every seven new characters come from outside the ranked goals. */
const coreShare = 3 / 7;

type Candidate = { id: string; glyph: string };
type Sentence = {
  id: string;
  purpose: string;
  prerequisiteIds: readonly string[];
  spans: readonly { characterId: string }[];
};

/**
 * Chooses new characters that form sentences with what the learner can read.
 * Candidates arrive in queue order. Sent-back characters go first, then the
 * top-ranked goal, and queue order fills any slot no sentence can use.
 */
export function chooseLessonCharacters<T extends Candidate>({
  candidates,
  sentences,
  known,
  slots,
  rankOf,
  sentBack = () => false,
  active = [],
  keepOrder = false,
}: {
  candidates: readonly T[];
  sentences: readonly Sentence[];
  known: ReadonlySet<string>;
  slots: number;
  /** The rank of a character's goal. Lower ranks come first. */
  rankOf: (id: string) => number;
  sentBack?: (id: string) => boolean;
  /** Characters already in the lesson, when choosing a replacement. */
  active?: readonly Candidate[];
  /** Fills spare slots in queue order, so common characters are not put off. */
  keepOrder?: boolean;
}): T[] {
  const chosen = candidates.filter(({ id }) => sentBack(id)).slice(0, slots);
  const lesson = new Set([...active, ...chosen].map(({ id }) => id));
  const queue = candidates.filter(({ id }) => !lesson.has(id));
  if (chosen.length === slots || !queue.length) return chosen;

  const byId = new Map(
    candidates.map((candidate) => [candidate.id, candidate]),
  );
  const position = new Map(candidates.map(({ id }, index) => [id, index]));
  // Characters each sentence still needs, in reading order.
  const lines = sentences.flatMap(({ id, purpose, prerequisiteIds, spans }) => {
    if (purpose !== 'lesson') return [];
    const needs = new Set(
      [
        ...spans.map(({ characterId }) => characterId),
        ...prerequisiteIds,
      ].filter((needed) => !known.has(needed)),
    );
    return needs.size &&
      [...needs].every((needed) => lesson.has(needed) || byId.has(needed))
      ? [{ id, needs: [...needs] }]
      : [];
  });
  const uses = new Map<string, number>();
  for (const { needs } of lines)
    for (const id of needs) uses.set(id, (uses.get(id) ?? 0) + 1);
  const topRank = rankOf(queue[0]!.id);
  let borrowed = active.filter(
    ({ id, glyph }) => common.has(glyph) && rankOf(id) > topRank,
  ).length;
  const take = (id: string) => {
    lesson.add(id);
    chosen.push(byId.get(id)!);
  };

  while (chosen.length < slots) {
    const waiting = queue.filter(({ id }) => !lesson.has(id));
    if (!waiting.length) break;
    const rank = rankOf(waiting[0]!.id);
    const near = new Set(
      waiting
        .filter(({ id }) => rankOf(id) === rank)
        .slice(0, lookAhead)
        .map(({ id }) => id),
    );
    const open = lines.map((line) => ({
      ...line,
      missing: line.needs.filter((id) => !lesson.has(id)),
    }));
    const readable = open.filter(({ missing }) => !missing.length).length;
    if (readable >= wantedSentences) {
      // Spend spare slots on characters that few sentences use. Otherwise they
      // pile up into lessons with nothing to read at the end of a goal.
      const [hardest] = keepOrder
        ? near
        : [...near].sort((a, b) => (uses.get(a) ?? 0) - (uses.get(b) ?? 0));
      take(hardest!);
      continue;
    }
    const options = new Map<
      string,
      { ids: string[]; extra: number; id: string }
    >();
    for (const { id, missing } of open) {
      if (!missing.length || missing.length > slots - chosen.length) continue;
      const extra = missing.filter((needed) => !near.has(needed));
      if (
        extra.length === missing.length ||
        extra.length > maxBorrowed - borrowed ||
        extra.some((needed) => !common.has(byId.get(needed)!.glyph))
      )
        continue;
      const key = [...missing].sort().join();
      if (!options.has(key))
        options.set(key, { ids: missing, extra: extra.length, id });
    }
    const ranked = [...options.values()].map((option) => {
      const added = new Set(option.ids);
      const gained = open.filter(
        ({ missing }) =>
          missing.length && missing.every((needed) => added.has(needed)),
      ).length;
      // Sentences beyond the ones a lesson shows add nothing.
      const useful = Math.min(gained, wantedSentences - readable);
      return {
        ...option,
        value: useful / option.ids.length,
        order:
          option.ids.reduce((sum, id) => sum + position.get(id)!, 0) /
          option.ids.length,
      };
    });
    ranked.sort(
      (a, b) =>
        b.value - a.value ||
        a.extra - b.extra ||
        a.order - b.order ||
        (a.id < b.id ? -1 : 1),
    );
    const best = ranked[0];
    if (best) {
      borrowed += best.extra;
      best.ids.forEach(take);
    } else take(waiting[0]!.id);
  }
  return chosen;
}

/**
 * Splits a lesson between ranked goals and core characters, the ones no ranked
 * goal needs. Either side fills in when the other runs short, and sent-back
 * characters still come first. A replacement restores the lesson's split.
 * Beginners know too little for every mix, so reading beats the split.
 */
export function chooseMixedLesson<T extends Candidate>({
  isCore,
  ...options
}: Parameters<typeof chooseLessonCharacters<T>>[0] & {
  isCore: (id: string) => boolean;
}): T[] {
  const {
    candidates,
    sentences,
    known,
    slots,
    rankOf,
    sentBack = () => false,
    active = [],
  } = options;
  const top = candidates.find(({ id }) => !sentBack(id));
  // An everyday character borrowed from a later goal counts as core too.
  const supports = ({ id, glyph }: Candidate) =>
    isCore(id) ||
    (top !== undefined && common.has(glyph) && rankOf(id) > rankOf(top.id));
  const chosen: T[] = [];
  const add = (from: readonly T[], count: number, keepOrder = false) => {
    if (count <= 0) return;
    const taken = new Set(chosen.map(({ id }) => id));
    chosen.push(
      ...chooseLessonCharacters({
        ...options,
        candidates: from.filter(({ id }) => !taken.has(id)),
        slots: count,
        active: [...active, ...chosen],
        keepOrder,
      }),
    );
  };
  const returning = candidates.filter(({ id }) => sentBack(id)).length;
  const core = Math.max(
    0,
    Math.min(
      Math.floor((active.length + slots) * coreShare) -
        active.filter(supports).length,
      candidates.filter(({ id }) => isCore(id)).length,
      slots - returning,
    ),
  );
  add(candidates, slots - core);
  add(
    candidates.filter(({ id }) => isCore(id)),
    core - chosen.filter(supports).length,
    true,
  );
  add(
    candidates.filter(({ id }) => !isCore(id)),
    slots - chosen.length,
  );
  add(candidates, slots - chosen.length);
  const readable = (rows: readonly Candidate[]) => {
    const lesson = new Set([...active, ...rows].map(({ id }) => id));
    return sentences.filter(({ purpose, prerequisiteIds, spans }) => {
      const needs = [
        ...spans.map(({ characterId }) => characterId),
        ...prerequisiteIds,
      ];
      return (
        purpose === 'lesson' &&
        needs.some((id) => lesson.has(id)) &&
        needs.every((id) => lesson.has(id) || known.has(id))
      );
    }).length;
  };
  const found = readable(chosen);
  if (found >= wantedSentences) return chosen;
  const unmixed = chooseLessonCharacters(options);
  return readable(unmixed) > found ? unmixed : chosen;
}
