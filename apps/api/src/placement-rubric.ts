import { z } from 'zod';
import {
  levelsSchema,
  releaseFilesSchema,
} from '../scripts/curriculum/schemas';

export const algorithmVersion = 'transit-threshold-v1';
const contentVersion = 'transit-sample-v1';
const questionIds = [
  'estimate',
  'station-sign',
  'family-directions',
  'edge-arrival-question',
  'edge-directions-question',
] as const;
const snapshotSchema = z.object({
  placement: releaseFilesSchema.shape.placement,
  sentences: releaseFilesSchema.shape.sentences,
  levels: levelsSchema,
});

export type DiagnosisAnswer = string | number[];
export type DiagnosisQuestion = {
  id: string;
  prompt: string;
} & (
  | {
      step: 'self-estimate' | 'practical';
      options: { id: string; label: string }[];
    }
  | { step: 'edge'; text: string; positions: number[] }
);

/** A new questionnaire must be reviewed against the cutoffs before using this rubric. */
export function readPlacementContent(snapshot: unknown) {
  const parsed = snapshotSchema.safeParse(snapshot);
  if (!parsed.success) return null;
  const { placement, sentences, levels } = parsed.data;
  const ordered = [...placement].sort((a, b) => a.order - b.order);
  if (
    ordered.length !== questionIds.length ||
    ordered.some(
      (item, index) =>
        item.id !== questionIds[index] ||
        item.order !== index + 1 ||
        item.setVersion !== contentVersion ||
        item.step !==
          (index === 0 ? 'self-estimate' : index < 3 ? 'practical' : 'edge'),
    )
  )
    return null;

  const questions: DiagnosisQuestion[] = [];
  for (const { id, prompt, ...item } of ordered) {
    if (item.step === 'edge') {
      const low = id === 'edge-arrival-question';
      const sentence = sentences.find(({ id }) => id === item.sentenceId);
      const level = low ? 'hsk-1' : 'hsk-2';
      if (
        !sentence ||
        sentence.purpose !== 'placement' ||
        sentence.level !== level ||
        item.level !== level ||
        sentence.spans.length !== (low ? 6 : 11)
      )
        return null;
      questions.push({
        id,
        prompt,
        step: item.step,
        text: sentence.text,
        positions: sentence.spans.map(({ start }) => start),
      });
    } else {
      const required =
        item.step === 'practical'
          ? ['independent', 'some', 'unknown']
          : ['legacy-one', 'legacy-six', 'unknown'];
      if (
        item.options.length !== required.length ||
        required.some((id) => !item.options.some((option) => option.id === id))
      )
        return null;
      questions.push({
        id,
        prompt,
        step: item.step,
        options: item.options.map(({ id, label }) => ({ id, label })),
      });
    }
  }
  const lower = levels.find(({ code }) => code === 'hsk-1');
  const higher = levels.find(({ code }) => code === 'hsk-2');
  if (!lower || !higher || lower.ordinal >= higher.ordinal) return null;
  return {
    version: contentVersion,
    questions,
    lower: { ordinal: lower.ordinal, label: lower.label },
    higher: { ordinal: higher.ordinal, label: higher.label },
  };
}

export function acceptsAnswer(
  question: DiagnosisQuestion,
  answer: DiagnosisAnswer,
) {
  if (question.step !== 'edge')
    return (
      typeof answer === 'string' &&
      question.options.some(({ id }) => id === answer)
    );
  return (
    Array.isArray(answer) &&
    new Set(answer).size === answer.length &&
    answer.every((position) => question.positions.includes(position))
  );
}

export function recommendPlacement(
  answers: Record<string, DiagnosisAnswer>,
): 'lower' | 'higher' | null {
  const [estimate, sign, family, first, second] = questionIds.map(
    (id) => answers[id],
  );
  if (
    typeof estimate !== 'string' ||
    typeof sign !== 'string' ||
    typeof family !== 'string' ||
    !Array.isArray(first) ||
    !Array.isArray(second)
  )
    return null;
  const strongHigher =
    second.length <= 1 ||
    (second.length === 2 &&
      (sign === 'independent' || family === 'independent'));
  return first.length <= 1 && strongHigher ? 'higher' : 'lower';
}
