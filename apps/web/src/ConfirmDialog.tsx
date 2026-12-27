import { useId, useLayoutEffect, useRef } from 'react';
import { Button } from './design/primitives';

export type Question = {
  title: string;
  detail: string;
  confirmLabel: string;
  cancelLabel?: string;
};

export function ConfirmDialog({
  question,
  onAnswer,
}: {
  question: Question;
  onAnswer: (confirmed: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    // Start on the choice that changes nothing.
    cancel.current?.focus();
  }, []);

  // Closing first returns focus to the button that asked the question.
  // Escape closes without a return value, so it counts as cancelling.
  return (
    <dialog
      ref={dialog}
      className="confirm-dialog"
      role="alertdialog"
      aria-labelledby={id + '-title'}
      aria-describedby={id + '-detail'}
      onClose={(event) =>
        onAnswer(event.currentTarget.returnValue === 'confirm')
      }
    >
      <h2 id={id + '-title'}>{question.title}</h2>
      <p id={id + '-detail'}>{question.detail}</p>
      <Button onClick={() => dialog.current?.close('confirm')}>
        {question.confirmLabel}
      </Button>
      <Button
        ref={cancel}
        variant="secondary"
        onClick={() => dialog.current?.close('')}
      >
        {question.cancelLabel ?? 'Cancel'}
      </Button>
    </dialog>
  );
}
