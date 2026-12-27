import { useEffect, useRef, useState } from 'react';
import { requestAccountProcedure } from './api';
import { Button } from './design/primitives';
import { MilestoneAbility, type EarnedMilestone } from './MilestoneAchievement';

/** Goals the learner has finished, each with its closing passage to reread. */
export function FinishedMilestones({
  getToken,
  onExit,
}: {
  getToken: () => Promise<string | null>;
  onExit: () => void;
}) {
  const [milestones, setMilestones] = useState<EarnedMilestone[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    requestAccountProcedure<{ milestones: EarnedMilestone[] }>(
      getToken,
      'listFinishedMilestones',
      undefined,
      signal,
    )
      .then((result) => {
        if (!signal.aborted) setMilestones(result.milestones);
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [getToken, attempt]);

  return (
    <div className="finished-milestones">
      <h2 ref={heading} tabIndex={-1}>
        Finished milestones
      </h2>
      {milestones ? (
        milestones.map((milestone) => (
          <MilestoneAbility key={milestone.id} milestone={milestone} />
        ))
      ) : failed ? (
        <>
          <p role="alert">Your finished milestones could not load.</p>
          <Button
            variant="secondary"
            onClick={() => {
              setFailed(false);
              setAttempt((count) => count + 1);
            }}
          >
            Try again
          </Button>
        </>
      ) : (
        <p role="status">Loading finished milestones…</p>
      )}
      <Button onClick={onExit}>Return Home</Button>
    </div>
  );
}
