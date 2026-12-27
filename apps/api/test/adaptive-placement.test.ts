import { expect, test } from 'vitest';
import {
  assessAdaptivePlacement,
  type DiagnosisAnswer,
} from '../src/adaptive-placement';

type Content = Parameters<typeof assessAdaptivePlacement>[0];
const options = ['independent', 'some', 'unknown'].map((id) => ({
  id,
  label: id,
}));

// Every excerpt samples five characters from each level that it checks.
const bank: Content['bank'] = new Map(
  [1, 2, 3, 4, 5, 6].map((ordinal) => [
    ordinal,
    {
      level: { ordinal, label: 'HSK ' + ordinal },
      scenarios: [1, 2].map((step) => ({
        id: `scenario-${ordinal}-${step}`,
        prompt: 'Can you read this?',
        step: 'practical' as const,
        options,
      })),
      edges: [
        [ordinal - 1, ordinal],
        [ordinal, ordinal],
        [ordinal, ordinal + 1],
      ].map((levels, step) => {
        const characters = levels.flatMap((level, half) =>
          Array.from({ length: 5 }, (_, index) => ({
            id: `${level}-${ordinal}-${step}-${half}-${index}`,
            ordinal: level,
            position: half * 5 + index,
          })),
        );
        return {
          question: {
            id: `edge-${ordinal}-${step}`,
            prompt: 'Mark characters',
            step: 'edge' as const,
            text: '',
            positions: characters.map(({ position }) => position),
          },
          characters,
        };
      }),
    },
  ]),
);
const content: Content = {
  estimate: { id: 'estimate', prompt: '', step: 'level-choice', options: [] },
  bank,
};

/** Answers every question as a reader who knows characters through `reads`. */
function place(choice: string, reads: number, scenario = 'independent') {
  const answers: Record<string, DiagnosisAnswer> = { estimate: choice };
  for (;;) {
    const state = assessAdaptivePlacement(content, answers);
    const next = state.questions.find(({ id }) => !(id in answers));
    if (!next) {
      expect(state.questions).toHaveLength(state.total);
      return { level: state.level?.ordinal, total: state.total };
    }
    const characters = [...bank.values()]
      .flatMap(({ edges }) => edges)
      .find(({ question }) => question.id === next.id)?.characters;
    answers[next.id] = characters
      ? characters
          .filter(({ ordinal }) => ordinal > reads)
          .map(({ position }) => position)
      : scenario;
  }
}

test.each([
  ['hsk-3', 3, 3, 6],
  ['hsk-3', 2, 2, 6],
  ['hsk-3', 1, 1, 9],
  ['hsk-3', 6, 4, 9],
  ['hsk-5', 2, 2, 12],
  ['hsk-5', 0, 1, 15],
  ['hsk-1', 1, 1, 6],
  ['hsk-1', 0, 1, 6],
  ['hsk-6', 6, 6, 6],
  ['unknown', 5, 5, 8],
])(
  'picking %s and reading through HSK %i gives HSK %i',
  (choice, reads, level, total) => {
    expect(place(choice, reads)).toEqual({ level, total });
  },
);

test('starts one level lower when the scenarios are difficult', () => {
  expect(place('hsk-4', 3, 'unknown')).toEqual({ level: 3, total: 6 });
});
