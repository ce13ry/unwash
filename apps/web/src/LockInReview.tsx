import { useEffect, useReducer, useRef } from 'react';
import type { PronunciationSystem, Track } from './api';
import { Button } from './design/primitives';
import { requiredPasses, reviewReducer, startReview } from './lock-in-review';
import { RevealCard, type ReviewCard } from './RevealCard';

export function LockInReview({
  cards,
  track,
  pronunciation,
  busy,
  onDirty,
  onComplete,
}: {
  cards: ReviewCard[];
  track: Track;
  pronunciation: PronunciationSystem;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onComplete: () => void;
}) {
  const [{ queue, revealed, turn }, dispatch] = useReducer(
    reviewReducer,
    cards.length,
    startReview,
  );
  const complete = useRef<HTMLButtonElement>(null);
  const item = queue[0];
  const card = item && cards[item.index];
  const dirty = revealed || turn > 0;

  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    if (!card && turn > 0) complete.current?.focus();
  }, [card, turn]);

  if (!card) {
    return (
      <div className="review-card">
        <p role="status">
          {cards.length
            ? 'All characters cleared.'
            : 'No new characters to review.'}
        </p>
        <Button ref={complete} disabled={busy} onClick={onComplete}>
          Continue to Reading
        </Button>
      </div>
    );
  }

  const passes =
    (cards.length - queue.length) * requiredPasses +
    queue.reduce((total, item) => total + item.passes, 0);

  return (
    <div className="review-card">
      <p className="review-progress" role="status">
        {passes} of {cards.length * requiredPasses} correct passes
      </p>
      <RevealCard
        card={card}
        track={track}
        pronunciation={pronunciation}
        revealed={revealed}
        turn={turn}
        busy={busy}
        onReveal={() => dispatch('reveal')}
        onAnswer={dispatch}
      />
    </div>
  );
}
