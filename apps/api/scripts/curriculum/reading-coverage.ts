import { selectReadingSentences } from '../../src/context-reading';
import {
  compareTeachingOrder,
  eligibleMilestones,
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
  alreadyKnows?: (id: string, index: number) => boolean;
};

const paces = [5, 6, 7, 8, 9, 10];
const knownPatterns = {
  none: () => false,
  some: (_: string, index: number) => index % 3 === 1,
  most: (_: string, index: number) => index % 3 !== 0,
};

/** Replays a new learner's lessons with the app's own ordering and sentence rules. */
export function simulateLessons(
  { characters, levels, milestones, sentences }: Snapshot,
  { start, target, pace, alreadyKnows }: Learner,
) {
  const ordinals = new Map(levels.map(({ code, ordinal }) => [code, ordinal]));
  const levelOf = ({ level }: { level: string }) => ordinals.get(level)!;
  // Every eligible milestone shares one rank here. Learners with several can rank them differently.
  const milestoneRank = new Map(
    eligibleMilestones(
      milestones.map((milestone) => ({
        ...milestone,
        min: ordinals.get(milestone.minLevel)!,
        max: ordinals.get(milestone.maxLevel)!,
      })),
      start,
      target,
    ).flatMap(({ characterIds }) => characterIds.map((id) => [id, 1] as const)),
  );
  const queue = characters
    .filter((row) => levelOf(row) >= start && levelOf(row) <= target)
    .sort(compareTeachingOrder(milestoneRank))
    .map((row, index) => ({
      ...row,
      known: alreadyKnows?.(row.id, index) ?? false,
    }));
  const readable = new Set(
    characters.filter((row) => levelOf(row) < start).map(({ id }) => id),
  );
  const lessons = [];
  while (queue.length) {
    const active: typeof queue = [];
    while (queue.length && active.length < pace) {
      const next = queue.shift()!;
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
        paces.flatMap((pace) =>
          Object.entries(knownPatterns).flatMap(([known, alreadyKnows]) =>
            simulateLessons(snapshot, { start, target, pace, alreadyKnows })
              .map(({ glyphs, sentences }, index) => ({
                start,
                target,
                pace,
                known,
                lesson: index + 1,
                glyphs,
                found: sentences.length,
              }))
              .filter(({ found }) => found < minimum),
          ),
        ),
      ),
  );
}
