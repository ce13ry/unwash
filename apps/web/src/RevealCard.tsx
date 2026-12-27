import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { PronunciationSystem, Track } from './api';
import {
  Button,
  CharacterDisplay,
  Pronunciation,
  WritingGrid,
} from './design/primitives';
import type { TeachingCard } from './Learn';
import { ReadingAudio } from './ReadingAudio';

export type ReviewCard = Pick<
  TeachingCard,
  'characterId' | 'glyph' | 'gloss' | 'pinyin' | 'zhuyin' | 'audioKey'
>;

export function RevealCard({
  card,
  track,
  pronunciation,
  revealed,
  turn,
  busy = false,
  heading: Heading = 'h4',
  onReveal,
  onAnswer,
  actions,
}: {
  card: ReviewCard;
  track: Track;
  pronunciation: PronunciationSystem;
  revealed: boolean;
  /** Counts answered cards. Focus moves to each new card after the first. */
  turn: number;
  busy?: boolean;
  /** One level below the heading of the screen that shows the card. */
  heading?: 'h3' | 'h4';
  onReveal: () => void;
  onAnswer?: (result: 'missed' | 'got_it') => void;
  /** Replaces Missed and Got it. */
  actions?: ReactNode;
}) {
  const revealButton = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const answerHeading = useId();

  useEffect(() => {
    if (revealed) answer.current?.focus();
    else if (turn > 0) revealButton.current?.focus();
  }, [revealed, turn]);

  const grid = (
    <WritingGrid>
      <CharacterDisplay
        text={card.glyph}
        script={track === 'mandarin-traditional' ? 'traditional' : 'simplified'}
        size="display"
      />
    </WritingGrid>
  );

  return revealed ? (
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
            <Pronunciation system={pronunciation} text={card[pronunciation]} />
          }
        />
      </div>
      {grid}
      <Heading id={answerHeading}>{card.gloss}</Heading>
      {actions ?? (
        <>
          <Button
            variant="missed"
            disabled={busy}
            onClick={() => onAnswer?.('missed')}
          >
            Missed
          </Button>
          <Button
            variant="positive"
            disabled={busy}
            onClick={() => onAnswer?.('got_it')}
          >
            Got it
          </Button>
        </>
      )}
    </div>
  ) : (
    <Button
      className="review-reveal"
      variant="secondary"
      ref={revealButton}
      disabled={busy}
      onClick={onReveal}
    >
      {grid}
      {/* CSS reserves the meaning's space without exposing it as text. */}
      <span className="review-prompt" data-gloss={card.gloss}>
        <span>Tap to Reveal</span>
      </span>
    </Button>
  );
}
