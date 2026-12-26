import { useEffect, useReducer, useRef, useState } from 'react';
import { v7 } from 'uuid';
import {
  requestAccountProcedure,
  type PronunciationSystem,
  type Track,
} from './api';
import { Button } from './design/primitives';
import { passReducer, startPass, type PracticeResult } from './practice-pass';
import { RevealCard, type ReviewCard } from './RevealCard';

type Deck = {
  action: 'deck';
  lessonId: string;
  cards: ReviewCard[];
  track: Track;
  pronunciation: PronunciationSystem;
};
type NoDeck = {
  action:
    'timezone_required' | 'lesson_first' | 'sunday' | 'unavailable' | 'empty';
};
type Pass = {
  operationId: string;
  lessonId: string;
  attempts: { characterId: string; result: PracticeResult }[];
};

const unavailable = {
  timezone_required: 'Set your time zone on Home first.',
  lesson_first:
    'Finish today’s lesson first. Its characters will be ready to practice here afterward.',
  sunday:
    'There are no new characters on Sunday. Today’s Flashcards return with your next lesson.',
  unavailable: 'Curriculum is temporarily unavailable.',
  empty: 'There are no new characters to practice today.',
};

export function TodayPractice({
  getToken,
  onExit,
  onOpenLesson,
  onOpenAll,
}: {
  getToken: () => Promise<string | null>;
  onExit: () => void;
  onOpenLesson: () => void;
  onOpenAll: () => void;
}) {
  const [deck, setDeck] = useState<Deck | NoDeck | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saveFailed, setSaveFailed] = useState(false);
  const [{ answers, revealed, turn }, dispatch] = useReducer(
    passReducer,
    startPass,
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const tryAgain = useRef<HTMLButtonElement>(null);
  const unsaved = useRef<Pass[]>([]);
  const saving = useRef(false);
  const ready = deck?.action === 'deck' ? deck : null;
  const finished = ready !== null && answers.length === ready.cards.length;

  useEffect(() => heading.current?.focus(), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    requestAccountProcedure<Deck | NoDeck>(
      getToken,
      'getTodayDeck',
      undefined,
      signal,
    ).then(
      (next) => {
        if (!signal.aborted) setDeck(next);
      },
      () => {
        if (!signal.aborted) setLoadFailed(true);
      },
    );
    return () => controller.abort();
  }, [getToken, attempt]);

  useEffect(() => {
    if (finished) tryAgain.current?.focus();
  }, [finished]);

  // Passes stay queued with their operation IDs until the server has them, so
  // a retry cannot record a pass twice. The queue keeps sending after exit.
  async function savePasses() {
    if (saving.current) return;
    saving.current = true;
    setSaveFailed(false);
    try {
      for (let pass = unsaved.current[0]; pass; pass = unsaved.current[0]) {
        await requestAccountProcedure(getToken, 'recordPass', pass);
        unsaved.current.shift();
      }
    } catch {
      setSaveFailed(true);
    } finally {
      saving.current = false;
    }
  }

  function endPass(results: PracticeResult[]) {
    if (ready && results.length)
      unsaved.current.push({
        operationId: v7(),
        lessonId: ready.lessonId,
        attempts: results.map((result, index) => ({
          characterId: ready.cards[index]!.characterId,
          result,
        })),
      });
    void savePasses();
  }

  function answer(result: PracticeResult) {
    dispatch(result);
    if (answers.length + 1 === ready?.cards.length)
      endPass([...answers, result]);
  }

  function exit() {
    // A finished pass is already queued.
    endPass(finished ? [] : answers);
    onExit();
  }

  return (
    <div className="lesson-session lesson-session--study">
      <div className="lesson-title">
        <Button
          variant="secondary"
          className="lesson-home-icon"
          aria-label="Back to Home"
          title="Back to Home"
          onClick={exit}
        >
          <span aria-hidden="true" />
        </Button>
        <h2 ref={heading} tabIndex={-1}>
          Today’s Flashcards
        </h2>
      </div>
      {!deck ? (
        loadFailed ? (
          <>
            <p role="alert">Today’s Flashcards could not load.</p>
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
        )
      ) : !ready ? (
        <>
          <p role="status">{unavailable[(deck as NoDeck).action]}</p>
          {deck.action === 'lesson_first' && (
            <Button onClick={onOpenLesson}>Go to Today’s Lesson</Button>
          )}
          {(deck.action === 'sunday' || deck.action === 'empty') && (
            <Button onClick={onOpenAll}>Go to All Flashcards</Button>
          )}
        </>
      ) : finished ? (
        <div className="review-card">
          <p className="review-progress" role="status">
            You’ve gone through all of today’s characters.
          </p>
          {saveFailed && (
            <>
              <p role="alert">Your answers could not be saved.</p>
              <Button variant="secondary" onClick={() => void savePasses()}>
                Save again
              </Button>
            </>
          )}
          <Button ref={tryAgain} onClick={() => dispatch('restart')}>
            Try Again
          </Button>
          <Button variant="secondary" onClick={exit}>
            Return Home
          </Button>
        </div>
      ) : (
        <div className="review-card">
          <p className="review-progress" role="status">
            Card {answers.length + 1} of {ready.cards.length}
          </p>
          <RevealCard
            card={ready.cards[answers.length]!}
            track={ready.track}
            pronunciation={ready.pronunciation}
            revealed={revealed}
            turn={turn}
            heading="h3"
            onReveal={() => dispatch('reveal')}
            onAnswer={answer}
          />
        </div>
      )}
    </div>
  );
}
