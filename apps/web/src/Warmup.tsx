import { useEffect, useState } from 'react';
import type { PronunciationSystem, Track } from './api';
import { sendBackQuestion } from './confirm-send-back';
import { Button } from './design/primitives';
import { RevealCard, type ReviewCard } from './RevealCard';
import { useConfirm } from './use-confirm';

export type WarmupCard = ReviewCard & { requeued: boolean };

export function Warmup({
  cards,
  track,
  pronunciation,
  busy,
  heading = 'h4',
  emptyText = 'No characters to review yet.',
  finishLabel = 'Continue to Learn',
  onDirty,
  onComplete,
}: {
  cards: WarmupCard[];
  track: Track;
  pronunciation: PronunciationSystem;
  busy: boolean;
  /** One level below the heading of the screen that shows the cards. */
  heading?: 'h3' | 'h4';
  emptyText?: string;
  /** Names what follows the last card. */
  finishLabel?: string;
  onDirty: (dirty: boolean) => void;
  onComplete: (selected: string[]) => void;
}) {
  const { confirm, dialog } = useConfirm();
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const card = cards[index];
  const dirty = revealed || index > 0 || selected.length > 0;

  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  if (!card)
    return (
      <div className="review-card">
        <p>{emptyText}</p>
        <Button disabled={busy} onClick={() => onComplete([])}>
          {finishLabel}
        </Button>
      </div>
    );

  const marked = selected.includes(card.characterId);
  const last = index === cards.length - 1;
  return (
    <div className="review-card warmup-card">
      <p className="review-progress" role="status">
        Character {index + 1} of {cards.length}
      </p>
      <RevealCard
        card={card}
        track={track}
        pronunciation={pronunciation}
        revealed={revealed}
        turn={index}
        busy={busy}
        heading={heading}
        onReveal={() => setRevealed(true)}
        actions={
          <>
            <Button
              disabled={busy}
              onClick={() => {
                if (last) onComplete(selected);
                else {
                  setRevealed(false);
                  setIndex(index + 1);
                }
              }}
            >
              {last ? finishLabel : 'Next character'}
            </Button>
            {card.requeued ? (
              <p className="review-note">Sent back to To-Learn.</p>
            ) : (
              <Button
                variant="secondary"
                className={marked ? 'review-marked' : undefined}
                disabled={busy}
                onClick={async () => {
                  if (marked)
                    setSelected((ids) =>
                      ids.filter((id) => id !== card.characterId),
                    );
                  else if (
                    await confirm(
                      sendBackQuestion(
                        card.glyph,
                        ' It will be sent when you finish this review.',
                      ),
                    )
                  )
                    setSelected((ids) => [...ids, card.characterId]);
                }}
              >
                {marked
                  ? '✓ Will be sent back · Undo'
                  : 'Send back to To-Learn'}
              </Button>
            )}
          </>
        }
      />
      {dialog}
    </div>
  );
}
