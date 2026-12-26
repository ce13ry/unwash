import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { PronunciationSystem, Track } from './api';
import {
  AudioControl,
  Button,
  Card,
  CharacterDisplay,
  ProgressIndicator,
  Pronunciation,
  WritingGrid,
} from './design/primitives';

type Reading = Record<PronunciationSystem, string>;
export type TeachingCard = Reading & {
  characterId: string;
  glyph: string;
  gloss: string;
  audioKey: string | null;
  compounds: (Reading & { id: string; text: string })[];
  example: string | null;
};

function TeachingAudio({
  audioKey,
  reading,
}: {
  audioKey: string | null;
  reading: ReactNode;
}) {
  const [status, setStatus] = useState<
    'ready' | 'loading' | 'playing' | 'unavailable'
  >('ready');
  const player = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      player.current?.pause();
      player.current = null;
    },
    [],
  );

  function play() {
    if (!audioKey || player.current) return;
    const audio = new Audio('https://unwash-audio.ubcguessr.com/' + audioKey);
    player.current = audio;
    setStatus('loading');
    function finish(next: 'ready' | 'unavailable') {
      if (player.current !== audio) return;
      player.current = null;
      setStatus(next);
    }
    audio.addEventListener('ended', () => finish('ready'), { once: true });
    audio.addEventListener('error', () => finish('unavailable'), {
      once: true,
    });
    void audio.play().then(
      () => {
        if (player.current === audio) setStatus('playing');
      },
      () => finish('unavailable'),
    );
  }

  return (
    <AudioControl
      status={audioKey ? status : 'unavailable'}
      onPlay={play}
      reading={reading}
    />
  );
}

export function Learn({
  cards,
  track,
  pronunciation,
  busy,
  onDirty,
  onAlreadyKnow,
  onComplete,
}: {
  cards: TeachingCard[];
  track: Track;
  pronunciation: PronunciationSystem;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onAlreadyKnow: (characterId: string) => void;
  onComplete: () => void;
}) {
  const [index, setIndex] = useState(0);
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const card = cards[index];
  const currentCard = card?.characterId;
  const previousCard = useRef(currentCard);
  const script =
    track === 'mandarin-traditional' ? 'traditional' : 'simplified';

  useEffect(() => {
    if (previousCard.current !== currentCard) heading.current?.focus();
    previousCard.current = currentCard;
  }, [currentCard]);

  useEffect(() => {
    onDirty(index > 0);
    return () => onDirty(false);
  }, [index, onDirty]);

  if (!card) {
    return (
      <div className="learn-card">
        <h4 tabIndex={-1} ref={heading}>
          No more characters to learn in this lesson
        </h4>
        <Button disabled={busy} onClick={onComplete}>
          Continue to Review
        </Button>
      </div>
    );
  }

  const last = index === cards.length - 1;
  return (
    <Card className="learn-card" headingId={headingId}>
      <ProgressIndicator
        label="Card progress"
        value={index + 1}
        max={cards.length}
        valueText={`Card ${index + 1} of ${cards.length}`}
      />
      <div className="learn-reading">
        <TeachingAudio
          key={card.characterId}
          audioKey={card.audioKey}
          reading={
            <Pronunciation system={pronunciation} text={card[pronunciation]} />
          }
        />
      </div>
      <WritingGrid>
        <CharacterDisplay text={card.glyph} script={script} size="display" />
      </WritingGrid>
      <h4 id={headingId} tabIndex={-1} ref={heading}>
        {card.gloss}
      </h4>
      {card.compounds.length > 0 && (
        <div className="learn-words">
          <h5>Common words</h5>
          <ul>
            {card.compounds.map((compound) => (
              <li key={compound.id}>
                <CharacterDisplay text={compound.text} script={script} />
                <Pronunciation
                  system={pronunciation}
                  text={compound[pronunciation]}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      {card.example && (
        <details key={card.characterId} className="learn-example">
          <summary>Example sentence</summary>
          <p>
            <CharacterDisplay text={card.example} script={script} />
          </p>
        </details>
      )}
      <div className="learn-actions">
        <Button
          disabled={busy}
          onClick={() => (last ? onComplete() : setIndex(index + 1))}
        >
          {last ? 'Continue to Review' : 'Next'}
        </Button>
        <Button
          variant="secondary"
          className="learn-known"
          disabled={busy}
          onClick={() => onAlreadyKnow(card.characterId)}
        >
          I Already Know This Character
        </Button>
      </div>
    </Card>
  );
}
