import type { Ref } from 'react';
import type { PronunciationSystem, Track } from './api';
import { Button, CharacterDisplay, Pronunciation } from './design/primitives';

export type SummaryCard = Record<PronunciationSystem, string> & {
  characterId: string;
  glyph: string;
  outcome: string | null;
};

export function LessonSummary({
  cards,
  track,
  pronunciation,
  heading,
  onExit,
  onContinue,
  busy,
  issue,
}: {
  cards: SummaryCard[];
  track: Track;
  pronunciation: PronunciationSystem;
  heading: Ref<HTMLHeadingElement>;
  onExit: () => void;
  onContinue: (() => void) | undefined;
  busy: boolean;
  issue: string;
}) {
  const script =
    track === 'mandarin-traditional' ? 'traditional' : 'simplified';
  return (
    <div className="lesson-session lesson-session--study bottom-action">
      <h2 ref={heading} tabIndex={-1}>
        Lesson complete
      </h2>
      {cards.length > 0 && (
        <ul className="lesson-summary" aria-label="Characters covered">
          {cards.map((card) => (
            <li key={card.characterId}>
              <CharacterDisplay text={card.glyph} script={script} />
              <Pronunciation
                system={pronunciation}
                text={card[pronunciation]}
              />
              {card.outcome === 'marked_already_known' && (
                <span>Already known</span>
              )}
              {card.outcome === 'character_requeued' && (
                <span>Back in To-Learn</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {issue && <p role="alert">{issue}</p>}
      {onContinue ? (
        <Button disabled={busy} onClick={onContinue}>
          Continue
        </Button>
      ) : (
        <Button onClick={onExit}>Return Home</Button>
      )}
    </div>
  );
}
