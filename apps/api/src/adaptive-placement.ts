import type { ReleaseFiles } from '../scripts/curriculum/schemas';

export const adaptivePlacementVersion = 'hsk-adaptive-preview-v3';

/** Whether a placement tested the level it recommends. */
export const testsStartingLevel = (contentVersion: string | null) =>
  contentVersion === adaptivePlacementVersion;

export type DiagnosisAnswer = string | number[];
export type DiagnosisQuestion = {
  id: string;
  prompt: string;
  level?: number;
} & (
  | {
      step: 'self-estimate' | 'practical' | 'level-choice';
      options: { id: string; label: string }[];
    }
  | { step: 'edge'; text: string; positions: number[] }
);

type Check = Extract<DiagnosisQuestion, { options: unknown }>;
type Boundary = Extract<DiagnosisQuestion, { step: 'edge' }>;
type Level = { ordinal: number; label: string };
type SampledCharacter = { id: string; ordinal: number; position: number };
type Bank = {
  level: Level;
  scenarios: Check[];
  edges: { question: Boundary; characters: SampledCharacter[] }[];
};

export function readAdaptivePlacement(
  placement: ReleaseFiles['placement'],
  sentences: ReleaseFiles['sentences'],
  levels: { code: string; ordinal: number; label: string }[],
  characters: Pick<ReleaseFiles['characters'][number], 'id' | 'level'>[],
) {
  const first = placement.find((row) => row.step === 'level-choice');
  if (
    !first ||
    first.order !== 1 ||
    levels.length !== 6 ||
    placement.length !== 31 ||
    placement.some((row) => row.setVersion !== adaptivePlacementVersion) ||
    first.options.length !== 7 ||
    !['unknown', 'hsk-1', 'hsk-2', 'hsk-3', 'hsk-4', 'hsk-5', 'hsk-6'].every(
      (id) => first.options.some((option) => option.id === id),
    )
  )
    return null;
  const bank = new Map<number, Bank>();
  const bySentence = new Map(sentences.map((row) => [row.id, row]));
  const byCharacter = new Map(
    characters.map(({ id, level }) => [id, Number(level.slice(4))]),
  );
  for (const { code, ordinal, label } of levels) {
    if (
      code !== 'hsk-' + ordinal ||
      ordinal < 1 ||
      ordinal > 6 ||
      bank.has(ordinal)
    )
      return null;
    const entry: Bank = { level: { ordinal, label }, scenarios: [], edges: [] };
    for (const row of placement) {
      if (
        (row.step !== 'practical' && row.step !== 'edge') ||
        row.level !== code
      )
        continue;
      const common = { id: row.id, prompt: row.prompt, level: ordinal };
      if (row.step === 'practical') {
        if (
          row.options.length !== 3 ||
          !['independent', 'some', 'unknown'].every((id) =>
            row.options.some((option) => option.id === id),
          )
        )
          return null;
        entry.scenarios.push({
          ...common,
          step: row.step,
          options: row.options,
        });
        continue;
      }
      const sentence = bySentence.get(row.sentenceId);
      if (
        !sentence ||
        sentence.purpose !== 'placement' ||
        sentence.level !== code
      )
        return null;
      if (sentence.spans.length > 48) return null;
      const sampled = sentence.spans.map(({ characterId, start }) => ({
        id: characterId,
        ordinal: byCharacter.get(characterId) ?? 0,
        position: start,
      }));
      if (!sampled.some((item) => item.ordinal === ordinal)) return null;
      entry.edges.push({
        question: {
          ...common,
          step: row.step,
          text: sentence.text,
          positions: sentence.spans.map(({ start }) => start),
        },
        characters: sampled,
      });
    }
    if (entry.scenarios.length !== 2 || entry.edges.length !== 3) return null;
    bank.set(ordinal, entry);
  }
  const estimate: Check = {
    id: first.id,
    prompt: first.prompt,
    step: first.step,
    options: first.options,
  };
  return { estimate, bank };
}

export function assessAdaptivePlacement(
  { estimate, bank }: NonNullable<ReturnType<typeof readAdaptivePlacement>>,
  answers: Record<string, DiagnosisAnswer>,
) {
  const questions: DiagnosisQuestion[] = [estimate];
  const choice = answers[estimate.id];
  // A second set of excerpts adds three more when the first is inconclusive.
  let total = choice === 'unknown' ? 8 : 6;
  let level: Level | null = null;
  // Characters marked unknown, with their levels.
  const missed = new Map<string, number>();
  const result = () => ({ questions, level, total, missed });
  if (typeof choice !== 'string') return result();

  // Two points for reading a scenario comfortably, one for some of it.
  const scoreScenarios = (ordinal: number) => {
    let score = 0;
    for (const question of bank.get(ordinal)!.scenarios) {
      questions.push(question);
      const answer = answers[question.id];
      if (typeof answer !== 'string') return null;
      score += answer === 'independent' ? 2 : answer === 'some' ? 1 : 0;
    }
    return score;
  };
  let candidate = choice === 'unknown' ? 3 : Number(choice.slice(4));
  if (!bank.has(candidate)) return result();
  let score = scoreScenarios(candidate);
  if (score === null) return result();
  if (choice === 'unknown') {
    candidate = score >= 3 ? 5 : score >= 1 ? 2 : 1;
    score = scoreScenarios(candidate);
    if (score === null) return result();
  }
  if (score < 3) candidate = Math.max(1, candidate - 1);

  const readExcerpts = (ordinal: number) => {
    const known = new Map<string, { ordinal: number; known: boolean }>();
    for (const { question, characters } of bank.get(ordinal)!.edges) {
      questions.push(question);
      const unknown = answers[question.id];
      if (!Array.isArray(unknown)) return null;
      for (const { id, ordinal, position } of characters) {
        if (unknown.includes(position)) missed.set(id, ordinal);
        known.set(id, {
          ordinal,
          known: !unknown.includes(position) && (known.get(id)?.known ?? true),
        });
      }
    }
    // Only characters taught at a level count toward knowing that level.
    return (level: number) => {
      const sample = [...known.values()].filter(
        (item) => item.ordinal === level,
      );
      return (
        sample.length > 0 &&
        sample.filter((item) => item.known).length >= sample.length * 0.8
      );
    };
  };
  let knows = readExcerpts(candidate);
  if (!knows) return result();
  let ordinal = candidate;
  if (knows(candidate)) {
    if (candidate < 6 && knows(candidate + 1)) {
      total += 3;
      const knowsNext = readExcerpts(candidate + 1);
      if (!knowsNext) return result();
      if (knowsNext(candidate + 1)) ordinal = candidate + 1;
    }
  } else {
    // Move down until the excerpts confirm a level. HSK 1 needs no proof.
    while (ordinal > 1 && !knows(ordinal)) {
      ordinal -= 1;
      if (ordinal === 1 || knows(ordinal)) break;
      total += 3;
      knows = readExcerpts(ordinal);
      if (!knows) return result();
    }
  }
  level = bank.get(ordinal)!.level;
  return result();
}
