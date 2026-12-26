import { useEffect, useRef, useState } from 'react';
import {
  requestAccountProcedure,
  trackNames,
  pronunciationNames,
  type Track,
  type PronunciationSystem,
} from './api';
import { Button } from './design/primitives';

type Readiness = {
  track: Track;
  pronunciation: PronunciationSystem;
  start: string;
  target: string;
  pace: number;
};

export function LearningHome({
  getToken,
  onAccountChange,
}: {
  getToken: () => Promise<string | null>;
  onAccountChange: () => void;
}) {
  const [state, setState] = useState<Readiness | null>(null);
  const [issue, setIssue] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    void requestAccountProcedure<Readiness>(
      getToken,
      'getReadiness',
      undefined,
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) setState(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setIssue(true);
      });
    return () => controller.abort();
  }, [getToken]);

  useEffect(() => {
    if (state) heading.current?.focus();
  }, [state]);

  if (issue)
    return (
      <>
        <p role="alert">Home could not load. Try again to continue.</p>
        <Button onClick={onAccountChange}>Try again</Button>
      </>
    );
  if (!state) return <p role="status">Loading Home…</p>;
  return (
    <>
      <h2 ref={heading} tabIndex={-1}>
        Your learning profile is ready
      </h2>
      <p>
        {trackNames[state.track]} · {pronunciationNames[state.pronunciation]}
      </p>
      <p>
        {state.start} to {state.target} · {state.pace} new characters per day
      </p>
    </>
  );
}
