import { selectReadingSentences } from '../../src/context-reading';
import { chooseMixedLesson } from '../../src/lesson-characters';
import {
  compareTeachingOrder,
  easiestFirst,
  eligibleMilestones,
  isCoreCharacter,
  milestoneRank,
} from '../../src/learning-plan-rules';
import type { CompiledRelease } from './compile';

type Snapshot = Pick<
  CompiledRelease['snapshot'],
  'characters' | 'levels' | 'milestones' | 'sentences'
>;
type Learner = {
  start: number;
  target: number;
  pace: number;
  /** The highest level assumed known. Defaults to the one below the start. */
  known?: number;
  alreadyKnows?: (id: string, index: number) => boolean;
  ranking?: readonly string[];
};

const paces = [5, 6, 7, 8, 9, 10];
const knownPatterns = {
  none: () => false,
  some: (_: string, index: number) => index % 3 === 1,
  most: (_: string, index: number) => index % 3 !== 0,
};

function goalsForRange(
  { levels, milestones }: Snapshot,
  start: number,
  target: number,
) {
  const ordinals = new Map(levels.map(({ code, ordinal }) => [code, ordinal]));
  const eligible = eligibleMilestones(
    milestones.map((milestone) => ({
      ...milestone,
      min: ordinals.get(milestone.minLevel)!,
      max: ordinals.get(milestone.maxLevel)!,
    })),
    start,
    target,
  );
  return easiestFirst(eligible);
}

export function readingRankings(
  snapshot: Snapshot,
  start: number,
  target: number,
) {
  const goals = goalsForRange(snapshot, start, target).map(({ id }) => id);
  return goals.length
    ? goals.map((_, index) => [...goals.slice(index), ...goals.slice(0, index)])
    : [[]];
}

/** Replays a new learner's lessons with the app's own ordering and sentence rules. */
export function simulateLessons(
  snapshot: Snapshot,
  { start, target, pace, known = start - 1, alreadyKnows, ranking }: Learner,
) {
  const { characters, levels, sentences } = snapshot;
  const ordinals = new Map(levels.map(({ code, ordinal }) => [code, ordinal]));
  const levelOf = ({ level }: { level: string }) => ordinals.get(level)!;
  const eligible = new Map(
    goalsForRange(snapshot, start, target).map((goal) => [goal.id, goal]),
  );
  const ranks = new Map<string, number>();
  for (const [index, goalId] of (ranking ?? [...eligible.keys()]).entries())
    for (const id of eligible.get(goalId)?.characterIds ?? [])
      if (!ranks.has(id)) ranks.set(id, index + 1);
  let queue = characters
    .filter((row) => levelOf(row) > known && levelOf(row) <= target)
    .sort(compareTeachingOrder(ranks))
    .map((row, index) => ({
      ...row,
      known: alreadyKnows?.(row.id, index) ?? false,
    }));
  const readable = new Set(
    characters.filter((row) => levelOf(row) <= known).map(({ id }) => id),
  );
  const lessons = [];
  while (queue.length) {
    const active: typeof queue = [];
    while (queue.length && active.length < pace) {
      const chosen = chooseMixedLesson({
        candidates: queue,
        sentences,
        known: readable,
        // The first draw fills the lesson. Replacements arrive one at a time.
        slots: active.length ? 1 : pace,
        rankOf: (id) => milestoneRank(ranks, id),
        isCore: (id) => isCoreCharacter(ranks, id),
        active,
      });
      const taken = new Set(chosen.map(({ id }) => id));
      queue = queue.filter(({ id }) => !taken.has(id));
      for (const next of chosen)
        if (next.known) readable.add(next.id);
        else active.push(next);
    }
    if (!active.length) break;
    const selected = selectReadingSentences(
      sentences,
      new Set(active.map(({ id }) => id)),
      readable,
    );
    lessons.push({
      glyphs: active.map(({ glyph }) => glyph).join(''),
      sentences: selected.map(({ id }) => id),
    });
    for (const { id } of active) readable.add(id);
  }
  return lessons;
}

/** Lists each lesson with fewer sentences than the minimum, across every range and pace. */
export function findReadingGaps(snapshot: Snapshot, minimum: number) {
  const ordinals = snapshot.levels
    .map(({ ordinal }) => ordinal)
    .sort((a, b) => a - b);
  return ordinals.flatMap((start) =>
    ordinals
      .filter((target) => target >= start)
      .flatMap((target) =>
        readingRankings(snapshot, start, target).flatMap((ranking) =>
          paces.flatMap((pace) =>
            Object.entries(knownPatterns).flatMap(([known, alreadyKnows]) =>
              simulateLessons(snapshot, {
                start,
                target,
                pace,
                alreadyKnows,
                ranking,
              })
                .map(({ glyphs, sentences }, index) => ({
                  start,
                  target,
                  pace,
                  known,
                  ranking,
                  lesson: index + 1,
                  glyphs,
                  found: sentences.length,
                }))
                .filter(({ found }) => found < minimum),
            ),
          ),
        ),
      ),
  );
}
