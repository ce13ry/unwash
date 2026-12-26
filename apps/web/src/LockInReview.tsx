import { useEffect, useId, useReducer, useRef } from 'react';
import type { PronunciationSystem, Track } from './api';
import {
  Button,
  CharacterDisplay,
  Pronunciation,
  WritingGrid,
} from './design/primitives';
import type { TeachingCard } from './Learn';
import { requiredPasses, reviewReducer, startReview } from './lock-in-review';
import { ReadingAudio } from './ReadingAudio';

export type ReviewCard = Pick<
  TeachingCard,
  'characterId' | 'glyph' | 'gloss' | 'pinyin' | 'zhuyin' | 'audioKey'
>;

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
  const revealButton = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const complete = useRef<HTMLButtonElement>(null);
  const answerHeading = useId();
  const item = queue[0];
  const card = item && cards[item.index];
  const dirty = revealed || turn > 0;

  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    if (revealed) answer.current?.focus();
    else if (turn > 0) (revealButton.current ?? complete.current)?.focus();
  }, [revealed, turn]);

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

  const grid = (
    <WritingGrid>
      <CharacterDisplay
        text={card.glyph}
        script={track === 'mandarin-traditional' ? 'traditional' : 'simplified'}
        size="display"
      />
    </WritingGrid>
  );
  const passes =
    (cards.length - queue.length) * requiredPasses +
    queue.reduce((total, item) => total + item.passes, 0);

  return (
    <div className="review-card">
      <p className="review-progress" role="status">
        {passes} of {cards.length * requiredPasses} correct passes
      </p>
      {revealed ? (
        <div
          className="review-answer"
          ref={answer}
          tabIndex={-1}
          aria-labelledby={answerHeading}
          role="group"
        >
          <div className="study-reading">
            <ReadingAudio
              audioKey={card.audioKey}
              reading={
                <Pronunciation
                  system={pronunciation}
                  text={card[pronunciation]}
                />
              }
            />
          </div>
          {grid}
          <h4 id={answerHeading}>{card.gloss}</h4>
          <Button
            variant="missed"
            disabled={busy}
            onClick={() => dispatch('missed')}
          >
            Missed
          </Button>
          <Button
            variant="positive"
            disabled={busy}
            onClick={() => dispatch('got_it')}
          >
            Got it
          </Button>
        </div>
      ) : (
        <Button
          className="review-reveal"
          variant="secondary"
          ref={revealButton}
          disabled={busy}
          onClick={() => dispatch('reveal')}
        >
          {grid}
          <span>Tap to Reveal</span>
        </Button>
      )}
    </div>
  );
}
