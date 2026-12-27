import { useEffect, useRef, useState } from 'react';
import type { PronunciationSystem, Track } from './api';
import { Button } from './design/primitives';
import { advanceReview, requiredPasses, startReview } from './lock-in-review';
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
  const [review, setReview] = useState(() =>
    startReview(cards.length, Math.random),
  );
  const { queue, revealed, turn } = review;
  const advance = (action: Parameters<typeof advanceReview>[1]) =>
    setReview(advanceReview(review, action, Math.random));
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
      <div className="review-card bottom-action">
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

  const totalPasses = cards.length * requiredPasses;
  const passes =
    (cards.length - queue.length) * requiredPasses +
    queue.reduce((total, item) => total + item.passes, 0);

  return (
    <div className="review-card">
      <div className="design-progress review-progress">
        <p role="status">
          {cards.length - queue.length} of {cards.length} characters cleared
        </p>
        {/* Each character needs several passes, so the bar moves sooner. */}
        <progress
          aria-label="Review progress"
          aria-valuetext={`${passes} of ${totalPasses} correct passes`}
          value={passes}
          max={totalPasses}
        />
      </div>
      <RevealCard
        card={card}
        track={track}
        pronunciation={pronunciation}
        revealed={revealed}
        turn={turn}
        busy={busy}
        onReveal={() => advance('reveal')}
        onAnswer={advance}
      />
    </div>
  );
}
