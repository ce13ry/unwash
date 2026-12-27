import type { Question } from './ConfirmDialog';

export function sendBackQuestion(glyph: string, timing = ''): Question {
  return {
    title: `Send ${glyph} back to To-Learn?`,
    detail: `You will learn it again in an upcoming lesson.${timing}`,
    confirmLabel: 'Send back',
  };
}
