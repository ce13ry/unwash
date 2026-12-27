import { z } from 'zod';
import {
  levelsSchema,
  releaseFilesSchema,
} from '../scripts/curriculum/schemas';

export const maxRankedMilestones = 100;
const planSnapshot = z.object({
  levels: levelsSchema,
  milestones: releaseFilesSchema.shape.milestones,
});

export function readPlanContent(snapshot: unknown, track: string) {
  const parsed = planSnapshot.safeParse(snapshot);
  if (!parsed.success) return null;
  const { levels, milestones } = parsed.data;
  if (levels.some(({ trackCode }) => trackCode !== track)) return null;
  const byCode = new Map(levels.map(({ code, ordinal }) => [code, ordinal]));
  const mapped = [];
  for (const { id, minLevel, maxLevel, goal } of milestones) {
    const min = byCode.get(minLevel);
    const max = byCode.get(maxLevel);
    if (min === undefined || max === undefined || min > max) return null;
    mapped.push({ id, goal, min, max });
  }
  return {
    levels: levels
      .map(({ ordinal, label }) => ({ ordinal, label }))
      .sort((a, b) => a.ordinal - b.ordinal),
    milestones: mapped,
  };
}

/** A target is above the start, unless the start is already the highest level. */
export function targetLevels<T extends { ordinal: number }>(
  levels: readonly T[],
  start: T,
) {
  const higher = levels.filter(({ ordinal }) => ordinal > start.ordinal);
  return higher.length ? higher : [start];
}

/**
 * The highest level assumed known. A tested starting level counts, but HSK 1 may
 * be a complete beginner, and a plan needs at least one level left to teach.
 */
export function knownThrough(start: number, target: number, tested: boolean) {
  return tested && start > 1 && target > start ? start : start - 1;
}

export function eligibleMilestones<T extends { min: number; max: number }>(
  milestones: readonly T[],
  start: number,
  target: number,
) {
  return milestones.filter(({ min, max }) => min >= start && max <= target);
}

/** The order a new ranking starts in: easiest first. */
export function easiestFirst<
  T extends { id: string; min: number; max: number },
>(milestones: readonly T[]): T[] {
  return [...milestones].sort(
    (a, b) =>
      a.min - b.min ||
      a.max - b.max ||
      (a.id < b.id ? -1 : Number(a.id > b.id)),
  );
}

/** Core characters, outside every ranked goal, sort after all of them. */
export const milestoneRank = (ranks: ReadonlyMap<string, number>, id: string) =>
  ranks.get(id) ?? maxRankedMilestones + 1;

export const isCoreCharacter = (
  ranks: ReadonlyMap<string, number>,
  id: string,
) => !ranks.has(id);

/** Orders new characters by ranked milestone, then sent-back priority, then teaching rank. */
export function compareTeachingOrder(
  ranks: ReadonlyMap<string, number>,
  queuePriority: (id: string) => number = () => 0,
) {
  const rank = (id: string) => milestoneRank(ranks, id);
  return (a: { id: string; rank: number }, b: { id: string; rank: number }) =>
    rank(a.id) - rank(b.id) ||
    queuePriority(b.id) - queuePriority(a.id) ||
    a.rank - b.rank ||
    (a.id < b.id ? -1 : Number(a.id > b.id));
}

export function isCompleteRanking(
  eligible: readonly { id: string }[],
  ranking: readonly string[],
) {
  const expected = new Set(eligible.map(({ id }) => id));
  return (
    ranking.length === eligible.length &&
    expected.size === eligible.length &&
    new Set(ranking).size === eligible.length &&
    ranking.every((id) => expected.has(id))
  );
}
