import { ReadingAudio } from './ReadingAudio';
import { useEffect, useId, useRef, useState } from 'react';
import type { PronunciationSystem, Track } from './api';
import {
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

export function Learn({
  cards,
  track,
  pronunciation,
  busy,
  onDirty,
  onAlreadyKnow,
  onAdvance,
  onComplete,
}: {
  cards: TeachingCard[];
  track: Track;
  pronunciation: PronunciationSystem;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onAlreadyKnow: (characterId: string) => void;
  onAdvance: () => void;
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
      <div className="study-reading">
        <ReadingAudio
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
          onClick={() => {
            if (last) onComplete();
            else {
              setIndex(index + 1);
              onAdvance();
            }
          }}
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
