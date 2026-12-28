import { useEffect, useRef, useState } from 'react';
import {
  requestAccountProcedure,
  type PronunciationSystem,
  type Track,
} from './api';
import { sendBackQuestion } from './confirm-send-back';
import { Button } from './design/primitives';
import { nextCard, removeCard, startCycle } from './practice-cycle';
import { RevealCard, type ReviewCard } from './RevealCard';
import { upcomingCards, useCharacterFonts } from './use-character-fonts';
import { useConfirm } from './use-confirm';

type Deck = {
  cards: ReviewCard[];
  track: Track;
  pronunciation: PronunciationSystem;
};

export function AllPractice({
  getToken,
  onExit,
  onSendBack,
}: {
  getToken: () => Promise<string | null>;
  onExit: () => void;
  /** Resolves once the character has left the learned library. */
  onSendBack: (card: { characterId: string }) => Promise<void>;
}) {
  const { confirm, dialog } = useConfirm();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [cycle, setCycle] = useState(() => startCycle([], Math.random));
  const [revealed, setRevealed] = useState(false);
  const [turn, setTurn] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ role: string; text: string } | null>(
    null,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const card = deck?.cards.find(
    ({ characterId }) => characterId === cycle.remaining[0],
  );
  const empty = deck !== null && !card;

  useCharacterFonts(
    cycle.remaining
      .slice(0, upcomingCards)
      .map(
        (id) =>
          deck?.cards.find(({ characterId }) => characterId === id)?.glyph,
      )
      .join(''),
    deck?.track,
  );

  useEffect(() => heading.current?.focus(), [empty]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    requestAccountProcedure<Deck>(
      getToken,
      'getAllDeck',
      undefined,
      signal,
    ).then(
      (next) => {
        if (signal.aborted) return;
        setDeck(next);
        setCycle(
          startCycle(
            next.cards.map(({ characterId }) => characterId),
            Math.random,
          ),
        );
      },
      () => {
        if (!signal.aborted) setLoadFailed(true);
      },
    );
    return () => controller.abort();
  }, [getToken, attempt]);

  function advance(next: typeof cycle) {
    setCycle(next);
    setRevealed(false);
    setTurn(turn + 1);
  }

  async function sendBack(current: ReviewCard) {
    if (!(await confirm(sendBackQuestion(current.glyph)))) return;
    setBusy(true);
    setMessage(null);
    try {
      await onSendBack(current);
      advance(removeCard(cycle, Math.random));
      setMessage({
        role: 'status',
        text: current.glyph + ' is back in To-Learn.',
      });
    } catch {
      setMessage({
        role: 'alert',
        text: 'The character could not be sent back. Try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lesson-session lesson-session--study">
      <div className="lesson-title">
        <Button
          variant="secondary"
          className="lesson-home-icon lesson-back-icon"
          aria-label="Back to library"
          title="Back to library"
          disabled={busy}
          onClick={onExit}
        >
          <span aria-hidden="true" />
        </Button>
        <h2 ref={heading} tabIndex={-1}>
          All Flashcards practice
        </h2>
      </div>
      {dialog}
      {card && deck ? (
        <div className="review-card">
          <RevealCard
            card={card}
            track={deck.track}
            pronunciation={deck.pronunciation}
            revealed={revealed}
            turn={turn}
            busy={busy}
            heading="h3"
            onReveal={() => {
              setMessage(null);
              setRevealed(true);
            }}
            actions={
              <>
                <Button
                  disabled={busy}
                  onClick={() => advance(nextCard(cycle, Math.random))}
                >
                  Next character
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void sendBack(card)}
                >
                  Send back to To-Learn
                </Button>
              </>
            }
          />
        </div>
      ) : empty ? (
        <p role="status">There are no learned characters to practice.</p>
      ) : loadFailed ? (
        <>
          <p role="alert">Flashcards could not load.</p>
          <Button
            onClick={() => {
              setLoadFailed(false);
              setAttempt(attempt + 1);
              heading.current?.focus();
            }}
          >
            Try loading again
          </Button>
        </>
      ) : (
        <p role="status">Loading flashcards…</p>
      )}
      {message && <p role={message.role}>{message.text}</p>}
    </div>
  );
}
