import { useEffect, useRef, useState } from 'react';
import type { PronunciationSystem, Track } from './api';
import {
  AudioControl,
  Button,
  CharacterDisplay,
  Pronunciation,
} from './design/primitives';

export type WarmupCard = {
  characterId: string;
  glyph: string;
  gloss: string;
  pinyin: string;
  zhuyin: string;
  audioKey: string | null;
  requeued: boolean;
};

export function Warmup({
  cards,
  track,
  pronunciation,
  busy,
  emptyText = 'No characters to review yet.',
  finishLabel = 'Continue to Learn',
  onDirty,
  onComplete,
}: {
  cards: WarmupCard[];
  track: Track;
  pronunciation: PronunciationSystem;
  busy: boolean;
  emptyText?: string;
  /** Names what follows the last card. */
  finishLabel?: string;
  onDirty: (dirty: boolean) => void;
  onComplete: (selected: string[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [status, setStatus] = useState<
    'ready' | 'loading' | 'playing' | 'unavailable'
  >('ready');
  const player = useRef<HTMLAudioElement | null>(null);
  const revealButton = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const card = cards[index];
  const dirty = revealed || index > 0 || selected.length > 0;

  useEffect(() => {
    if (revealed) answer.current?.focus();
  }, [revealed]);

  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    if (index > 0) revealButton.current?.focus();
    return () => {
      player.current?.pause();
      player.current = null;
    };
  }, [index]);

  function play(audioKey: string) {
    const audio = new Audio('https://unwash-audio.ubcguessr.com/' + audioKey);
    player.current = audio;
    setStatus('loading');
    function update(next: typeof status) {
      if (player.current === audio) setStatus(next);
    }
    audio.addEventListener('ended', () => update('ready'), { once: true });
    audio.addEventListener('error', () => update('unavailable'), {
      once: true,
    });
    void audio.play().then(
      () => update('playing'),
      () => update('unavailable'),
    );
  }

  if (!card)
    return (
      <>
        <p>{emptyText}</p>
        <Button disabled={busy} onClick={() => onComplete([])}>
          {finishLabel}
        </Button>
      </>
    );

  const marked = selected.includes(card.characterId);
  const last = index === cards.length - 1;
  return (
    <div className="warmup-card">
      <p role="status">
        Character {index + 1} of {cards.length}
      </p>
      <CharacterDisplay
        text={card.glyph}
        size="display"
        script={track === 'mandarin-traditional' ? 'traditional' : 'simplified'}
      />
      {revealed ? (
        <>
          <div ref={answer} tabIndex={-1}>
            <Pronunciation system={pronunciation} text={card[pronunciation]} />
            <p>{card.gloss}</p>
          </div>
          <AudioControl
            status={card.audioKey ? status : 'unavailable'}
            onPlay={() => {
              if (card.audioKey) play(card.audioKey);
            }}
          />
          {card.requeued ? (
            <p>Sent back to To-Learn.</p>
          ) : (
            <Button
              variant="secondary"
              aria-pressed={marked}
              disabled={busy}
              onClick={() => {
                setSelected((ids) =>
                  marked
                    ? ids.filter((id) => id !== card.characterId)
                    : [...ids, card.characterId],
                );
              }}
            >
              Send back to To-Learn
            </Button>
          )}
          <Button
            disabled={busy}
            onClick={() => {
              if (last) onComplete(selected);
              else {
                setRevealed(false);
                setStatus('ready');
                setIndex(index + 1);
              }
            }}
          >
            {last ? finishLabel : 'Next character'}
          </Button>
        </>
      ) : (
        <Button ref={revealButton} onClick={() => setRevealed(true)}>
          Reveal
        </Button>
      )}
    </div>
  );
}
