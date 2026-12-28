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
  onDirty,
  onComplete,
}: {
  cards: WarmupCard[];
  track: Track;
  pronunciation: PronunciationSystem;
  busy: boolean;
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
      <div className="review-card bottom-action">
        <p>No characters to review yet.</p>
        <Button disabled={busy} onClick={() => onComplete([])}>
          Continue to Learn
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
        heading="h4"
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
              {last ? 'Continue to Learn' : 'Next character'}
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
