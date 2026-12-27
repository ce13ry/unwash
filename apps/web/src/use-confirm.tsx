import { useCallback, useState } from 'react';
import { ConfirmDialog, type Question } from './ConfirmDialog';

/** Asks a yes-or-no question in the app. Render `dialog` where it is used. */
export function useConfirm() {
  const [asked, setAsked] = useState<{
    question: Question;
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const confirm = useCallback(
    (question: Question) =>
      new Promise<boolean>((resolve) => setAsked({ question, resolve })),
    [],
  );
  const dialog = asked && (
    <ConfirmDialog
      question={asked.question}
      onAnswer={(confirmed) => {
        setAsked(null);
        asked.resolve(confirmed);
      }}
    />
  );
  return { confirm, dialog };
}
