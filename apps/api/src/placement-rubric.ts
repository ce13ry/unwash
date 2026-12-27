import { z } from 'zod';
import {
  levelsSchema,
  releaseFilesSchema,
} from '../scripts/curriculum/schemas';
import {
  adaptivePlacementVersion,
  assessAdaptivePlacement,
  readAdaptivePlacement,
  type DiagnosisAnswer,
  type DiagnosisQuestion,
} from './adaptive-placement';
export type { DiagnosisAnswer, DiagnosisQuestion } from './adaptive-placement';

export const algorithmVersion = 'transit-threshold-v1';
const contentVersion = 'transit-sample-v1';
export const hskPreviewPlacement = 'hsk-preview-placement-v1';
export const hskEstimateOptions = [
  ...['one', 'two', 'three', 'four', 'five', 'six'].map((level, index) => ({
    id: 'legacy-' + level,
    label: 'Level ' + (index + 1),
    legacyId: 'legacy-level-' + (index + 1),
  })),
  { id: 'unknown', label: 'I don’t know' },
];
const questionIds = [
  'estimate',
  'station-sign',
  'family-directions',
  'edge-arrival-question',
  'edge-directions-question',
] as const;
const snapshotSchema = z.object({
  release: z.object({ intent: z.string() }).optional(),
  placement: releaseFilesSchema.shape.placement,
  sentences: releaseFilesSchema.shape.sentences,
  levels: levelsSchema,
  characters: z
    .array(z.object({ id: z.string(), level: z.string() }))
    .optional(),
});

/** A new questionnaire must be reviewed against the cutoffs before using this rubric. */
export function readPlacementContent(snapshot: unknown) {
  const parsed = snapshotSchema.safeParse(snapshot);
  if (!parsed.success) return null;
  const { placement, sentences, levels, release, characters } = parsed.data;
  const ordered = [...placement].sort((a, b) => a.order - b.order);
  const lower = levels.find(({ code }) => code === 'hsk-1');
  const higher = levels.find(({ code }) => code === 'hsk-2');
  if (!lower || !higher || lower.ordinal >= higher.ordinal) return null;
  const bounds = {
    lower: { ordinal: lower.ordinal, label: lower.label },
    higher: { ordinal: higher.ordinal, label: higher.label },
  };
  if (ordered[0]?.setVersion === adaptivePlacementVersion) {
    if (!characters) return null;
    const adaptive = readAdaptivePlacement(
      ordered,
      sentences,
      levels,
      characters,
    );
    return (
      adaptive && {
        ...bounds,
        version: adaptivePlacementVersion,
        adaptive,
        questions: [adaptive.estimate] as DiagnosisQuestion[],
        startLevels: undefined,
      }
    );
  }
  const expanded =
    release?.intent === 'preview' &&
    ordered[0]?.setVersion === hskPreviewPlacement;
  const version = expanded ? hskPreviewPlacement : contentVersion;
  if (
    ordered.length !== questionIds.length ||
    ordered.some(
      (item, index) =>
        item.id !== questionIds[index] ||
        item.order !== index + 1 ||
        item.setVersion !== version ||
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
    } else if (item.step === 'self-estimate' || item.step === 'practical') {
      const required =
        item.step === 'practical'
          ? ['independent', 'some', 'unknown']
          : expanded
            ? hskEstimateOptions.map(({ id }) => id)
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
    } else return null;
  }
  return {
    ...bounds,
    version,
    adaptive: undefined,
    questions: expanded
      ? questions.filter(({ step }) => step !== 'self-estimate')
      : questions,
    startLevels: expanded
      ? levels
          .map(({ ordinal, label }) => ({ ordinal, label }))
          .sort((a, b) => a.ordinal - b.ordinal)
      : undefined,
  };
}

export function placementProgress(
  content: NonNullable<ReturnType<typeof readPlacementContent>>,
  answers: Record<string, DiagnosisAnswer>,
) {
  if (content.adaptive)
    return {
      ...assessAdaptivePlacement(content.adaptive, answers),
      atUpperLimit: false,
    };
  const band = recommendPlacement(answers, !content.startLevels);
  return {
    questions: content.questions,
    total: content.questions.length,
    level: band ? content[band] : null,
    atUpperLimit: band === 'higher',
    missed: new Map<string, number>(),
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
  requireEstimate = true,
): 'lower' | 'higher' | null {
  const [estimate, sign, family, first, second] = questionIds.map(
    (id) => answers[id],
  );
  if (
    (requireEstimate && typeof estimate !== 'string') ||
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
