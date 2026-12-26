import { useEffect, useRef, useState } from 'react';
import { v7 } from 'uuid';
import {
  AccountRequestError,
  requestAccountProcedure,
  type Track,
} from './api';
import {
  Button,
  CharacterDisplay,
  ProgressIndicator,
} from './design/primitives';

type Answer = string | number[];
type Question = { id: string; prompt: string } & (
  | {
      step: 'self-estimate' | 'practical';
      options: { id: string; label: string }[];
    }
  | { step: 'edge'; text: string; positions: number[] }
);
type DiagnosisState = {
  releaseId: string;
  preferenceRevision: string | null;
  revision: string | null;
  track: Track;
  questions: Question[];
  answers: Record<string, Answer>;
  recommendation: {
    label: string;
    atUpperLimit: boolean;
    confirmed: boolean;
  } | null;
};
type Action = { questionId: string; answer: Answer } | null;

function nextQuestion(state: DiagnosisState) {
  const index = state.questions.findIndex(
    ({ id }) => !Object.hasOwn(state.answers, id),
  );
  return index < 0 ? state.questions.length : index;
}

export function Diagnosis({
  getToken,
  onConfirmed,
  onPreferences,
}: {
  getToken: () => Promise<string | null>;
  onConfirmed: () => void;
  onPreferences: () => void;
}) {
  const [state, setState] = useState<DiagnosisState | null>(null);
  const [position, setPosition] = useState(0);
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  const pending = useRef<{ key: string; operationId: string } | null>(null);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const question = state?.questions[position];
  const recommendation = state?.recommendation;

  useEffect(() => {
    const controller = new AbortController();
    void requestAccountProcedure<DiagnosisState>(
      getToken,
      'getDiagnosis',
      undefined,
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setState(data);
        setPosition(nextQuestion(data));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const status = error instanceof AccountRequestError ? error.status : 0;
        setIssue(
          status === 401
            ? 'Your session ended. Sign in again to continue.'
            : status === 404
              ? 'Placement is unavailable for this curriculum release.'
              : 'Your placement could not load. Try again or review your preferences.',
        );
      });
    return () => controller.abort();
  }, [getToken, reload]);

  useEffect(() => {
    heading.current?.focus();
  }, [position, question?.id, recommendation?.label]);

  function refresh() {
    setState(null);
    setReload((value) => value + 1);
  }

  async function submit(action: Action) {
    if (!state || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setIssue(null);
    const input = {
      releaseId: state.releaseId,
      revision: state.revision,
      preferenceRevision: state.preferenceRevision,
      ...action,
    };
    const key = JSON.stringify(input);
    const operationId =
      pending.current?.key === key ? pending.current.operationId : v7();
    pending.current = { key, operationId };

    try {
      const data = await requestAccountProcedure<DiagnosisState>(
        getToken,
        action ? 'saveDiagnosisAnswer' : 'confirmPlacement',
        { ...input, operationId },
      );
      pending.current = null;
      setState(data);
      if (!action && data.recommendation?.confirmed) onConfirmed();
      else if (action) setPosition(Math.min(position + 1, nextQuestion(data)));
    } catch (error) {
      const status = error instanceof AccountRequestError ? error.status : 0;
      if (status === 401) {
        setState(null);
        setIssue('Your session ended. Sign in again to continue.');
      } else if ([400, 404, 409].includes(status)) {
        pending.current = null;
        setIssue('Placement has changed. Review the saved progress below.');
        refresh();
      } else {
        setIssue(
          status === 429
            ? 'Take a short pause, then try again.'
            : 'Saving failed. Try again to continue.',
        );
      }
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="diagnosis">
      {issue && <p role="alert">{issue}</p>}
      {!state ? (
        issue ? (
          <div className="diagnosis-actions">
            <Button
              onClick={() => {
                setIssue(null);
                refresh();
              }}
            >
              Try again
            </Button>
            <Button variant="secondary" onClick={onPreferences}>
              Review preferences
            </Button>
          </div>
        ) : (
          <p role="status">Loading placement…</p>
        )
      ) : question ? (
        <>
          <ProgressIndicator
            value={Object.keys(state.answers).length}
            max={state.questions.length}
            label="Placement progress"
            valueText={`Question ${position + 1} of ${state.questions.length} · ${state.questions.length - Object.keys(state.answers).length} left`}
          />
          <h2 ref={heading} tabIndex={-1}>
            {question.prompt}
          </h2>
          <DiagnosisQuestion
            key={question.id + (state.revision ?? '')}
            question={question}
            initial={state.answers[question.id]}
            track={state.track}
            saving={saving}
            onSubmit={(answer) =>
              void submit({ questionId: question.id, answer })
            }
          />
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() =>
              position ? setPosition(position - 1) : onPreferences()
            }
          >
            {position ? 'Previous question' : 'Back to preferences'}
          </Button>
        </>
      ) : (
        recommendation && (
          <>
            <h2 ref={heading} tabIndex={-1}>
              Recommended start: {recommendation.label}
            </h2>
            <p>
              {recommendation.atUpperLimit
                ? 'Your answers support this starting point. It is the highest level this placement can recommend.'
                : 'This starting point gives you time to build familiarity with the characters you met here.'}
            </p>
            <div className="diagnosis-actions">
              <Button
                disabled={saving}
                onClick={() =>
                  recommendation.confirmed ? onConfirmed() : void submit(null)
                }
              >
                {saving
                  ? 'Saving…'
                  : recommendation.confirmed
                    ? 'Continue'
                    : 'Confirm starting level'}
              </Button>
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => setPosition(0)}
              >
                Review answers
              </Button>
            </div>
          </>
        )
      )}
    </div>
  );
}

function DiagnosisQuestion({
  question,
  initial,
  track,
  saving,
  onSubmit,
}: {
  question: Question;
  initial: Answer | undefined;
  track: Track;
  saving: boolean;
  onSubmit: (answer: Answer) => void;
}) {
  const [answer, setAnswer] = useState<Answer>(
    initial ?? (question.step === 'edge' ? [] : ''),
  );
  const positions = Array.isArray(answer) ? answer : [];
  const script = track === 'mandarin-simplified' ? 'simplified' : 'traditional';
  return (
    <form
      className="preference-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (answer !== '') onSubmit(answer);
      }}
    >
      {question.step === 'edge' ? (
        <fieldset disabled={saving}>
          <legend>Characters you don’t recognize</legend>
          <div className="diagnosis-sentence">
            {Array.from(question.text, (character, index) =>
              question.positions.includes(index) ? (
                <label className="diagnosis-character" key={index}>
                  <input
                    type="checkbox"
                    checked={positions.includes(index)}
                    aria-label={`Unknown character ${character}, position ${question.positions.indexOf(index) + 1}`}
                    onChange={(event) =>
                      setAnswer(
                        event.target.checked
                          ? [...positions, index].sort((a, b) => a - b)
                          : positions.filter((position) => position !== index),
                      )
                    }
                  />
                  <CharacterDisplay text={character} script={script} />
                </label>
              ) : (
                <CharacterDisplay
                  key={index}
                  text={character}
                  script={script}
                />
              ),
            )}
          </div>
        </fieldset>
      ) : (
        <fieldset disabled={saving}>
          <legend>Choose one answer</legend>
          {question.options.map(({ id, label }) => (
            <label className="preference-option" key={id}>
              <input
                type="radio"
                name="diagnosis-choice"
                checked={answer === id}
                onChange={() => setAnswer(id)}
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
      )}
      <Button type="submit" disabled={saving || answer === ''}>
        {saving
          ? 'Saving…'
          : question.step === 'edge' && !positions.length
            ? 'I recognize all characters'
            : 'Continue'}
      </Button>
    </form>
  );
}
