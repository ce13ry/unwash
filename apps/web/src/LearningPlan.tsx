import { useEffect, useRef, useState } from 'react';
import { v7 } from 'uuid';
import {
  AccountRequestError,
  offerPronunciationChoice,
  pronunciationNames,
  requestAccountProcedure,
  trackNames,
  type PronunciationSystem,
  type Track,
} from './api';
import { Button } from './design/primitives';
import { RankMilestones } from './RankMilestones';

type Level = { ordinal: number; label: string };
type Milestone = { id: string; goal: string };
type Plan = {
  revision: string | null;
  preferenceRevision: string | null;
  placementRevision: string;
  track: Track;
  pronunciation: PronunciationSystem;
  start: Level;
  targets: Level[];
  target: number | null;
  pace: number | null;
  eligible: Milestone[];
  ranking: string[] | null;
};
type Choice =
  { target: number; pace: number } | { ranking: string[] } | 'finish';
type View = 'choices' | 'ranking' | 'saved';
const paces = [5, 6, 7, 8, 9, 10];

function savedView(plan: Plan): View {
  if (plan.target === null) return 'choices';
  return plan.ranking === null ? 'ranking' : 'saved';
}

export function LearningPlan({
  getToken,
  onPlacement,
  onCompleted,
}: {
  getToken: () => Promise<string | null>;
  onPlacement: () => void;
  onCompleted: () => void;
}) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [view, setView] = useState<View>('choices');
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [issue, setIssue] = useState<string | null>(null);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void requestAccountProcedure<Plan>(
      getToken,
      'getPlan',
      undefined,
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setPlan(data);
        setView(savedView(data));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const status = error instanceof AccountRequestError ? error.status : 0;
        setIssue(
          status === 401
            ? 'Your session ended. Sign in again to continue.'
            : status === 409
              ? 'Review and confirm placement to set up your learning plan.'
              : status === 404
                ? 'Learning plan content is unavailable for this release.'
                : 'Your learning plan could not load. Try again.',
        );
      });
    return () => controller.abort();
  }, [getToken, reload]);

  useEffect(() => {
    heading.current?.focus();
  }, [view, plan?.revision]);

  function reloadPlan() {
    setPlan(null);
    setReload((value) => value + 1);
  }

  async function submit(choice: Choice) {
    if (!plan || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setIssue(null);
    const input = {
      ...(choice === 'finish'
        ? { preferenceRevision: plan.preferenceRevision }
        : choice),
      revision: plan.revision,
      placementRevision: plan.placementRevision,
    };
    const key = JSON.stringify(input);
    const operationId =
      pending.current?.key === key ? pending.current.id : v7();
    pending.current = { key, id: operationId };
    try {
      if (choice === 'finish') {
        await requestAccountProcedure<{ completed: true }>(
          getToken,
          'confirmOnboarding',
          { ...input, operationId },
        );
        pending.current = null;
        onCompleted();
        return;
      }
      const saved = await requestAccountProcedure<Plan>(
        getToken,
        'ranking' in choice ? 'rankMilestones' : 'savePlan',
        { ...input, operationId },
      );
      pending.current = null;
      setPlan(saved);
      setView(savedView(saved));
    } catch (error) {
      const status = error instanceof AccountRequestError ? error.status : 0;
      if (status === 401) {
        setPlan(null);
        setIssue('Your session ended. Sign in again to continue.');
      } else if (status === 409 || status === 400) {
        pending.current = null;
        setIssue(
          'Your plan may have changed. Review the saved choices before continuing.',
        );
        reloadPlan();
      } else {
        setIssue(
          choice === 'finish'
            ? 'Setup could not be confirmed. Try again to continue.'
            : 'Your plan could not be saved. Try again to continue.',
        );
      }
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const targetLabel = plan?.targets.find(
    ({ ordinal }) => ordinal === plan.target,
  )?.label;
  return (
    <div className="learning-plan">
      {issue && <p role="alert">{issue}</p>}
      {!plan ? (
        issue ? (
          <div className="setup-actions">
            <Button
              onClick={() => {
                setIssue(null);
                reloadPlan();
              }}
            >
              Try again
            </Button>
            <Button variant="secondary" onClick={onPlacement}>
              Review placement
            </Button>
          </div>
        ) : (
          <p role="status">Loading learning plan…</p>
        )
      ) : view === 'choices' ? (
        <>
          <h2 ref={heading} tabIndex={-1}>
            Set your target and pace
          </h2>
          <p>Starting level: {plan.start.label}</p>
          <PlanChoices
            key={plan.revision ?? 'new-plan'}
            plan={plan}
            saving={saving}
            onSubmit={(choice) => void submit(choice)}
          />
          <Button variant="secondary" disabled={saving} onClick={onPlacement}>
            Review placement
          </Button>
        </>
      ) : view === 'ranking' ? (
        <>
          <h2 ref={heading} tabIndex={-1}>
            Rank your milestones
          </h2>
          <p>
            Your order decides what you work toward first. Your plan still
            covers every eligible milestone.
          </p>
          <RankMilestones
            key={plan.revision}
            eligible={plan.eligible}
            ranking={plan.ranking}
            saving={saving}
            dragging={dragging}
            onDraggingChange={setDragging}
            onSubmit={(ranking) => void submit({ ranking })}
          />
          <Button
            variant="secondary"
            disabled={saving || dragging}
            onClick={() => setView('choices')}
          >
            Edit target and pace
          </Button>
        </>
      ) : (
        <>
          <h2 ref={heading} tabIndex={-1}>
            Learning plan saved
          </h2>
          <p>
            {trackNames[plan.track]}
            {offerPronunciationChoice &&
              ` · ${pronunciationNames[plan.pronunciation]}`}
          </p>
          <p>
            {plan.start.label} to {targetLabel} · {plan.pace} new characters per
            day
          </p>
          {plan.ranking?.length ? (
            <ol className="plan-review-milestones">
              {plan.ranking.map((id) => (
                <li key={id}>
                  {plan.eligible.find((milestone) => milestone.id === id)?.goal}
                </li>
              ))}
            </ol>
          ) : (
            <p>There are no milestones in this range.</p>
          )}
          <p>
            Your Mandarin track and starting level will be fixed when you finish
            setup.
          </p>
          <div className="setup-actions">
            <Button disabled={saving} onClick={() => void submit('finish')}>
              {saving ? 'Confirming…' : 'Confirm and finish setup'}
            </Button>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => setView('choices')}
            >
              Edit target and pace
            </Button>
            {plan.ranking?.length ? (
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => setView('ranking')}
              >
                Edit milestone order
              </Button>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

function PlanChoices({
  plan,
  saving,
  onSubmit,
}: {
  plan: Plan;
  saving: boolean;
  onSubmit: (choice: { target: number; pace: number }) => void;
}) {
  const [target, setTarget] = useState<number | ''>(plan.target ?? '');
  const [pace, setPace] = useState<number | ''>(plan.pace ?? '');
  return (
    <form
      className="preference-form plan-choices"
      onSubmit={(event) => {
        event.preventDefault();
        if (target !== '' && pace !== '') onSubmit({ target, pace });
      }}
    >
      <label>
        Target level
        <select
          required
          value={target}
          disabled={saving}
          onChange={(event) =>
            setTarget(event.target.value ? Number(event.target.value) : '')
          }
        >
          <option value="">Choose a target level</option>
          {plan.targets.map(({ ordinal, label }) => (
            <option value={ordinal} key={ordinal}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        New characters per day
        <select
          required
          value={pace}
          disabled={saving}
          onChange={(event) =>
            setPace(event.target.value ? Number(event.target.value) : '')
          }
        >
          <option value="">Choose a daily pace</option>
          {paces.map((size) => (
            <option value={size} key={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" disabled={saving || target === '' || pace === ''}>
        {saving ? 'Saving…' : 'Continue to milestones'}
      </Button>
    </form>
  );
}
