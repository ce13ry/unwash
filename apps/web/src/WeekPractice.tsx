import { useEffect, useReducer, useRef, useState } from 'react';
import { v7 } from 'uuid';
import {
  requestAccountProcedure,
  type PronunciationSystem,
  type Track,
} from './api';
import { sendBackQuestion } from './confirm-send-back';
import { Button, CharacterDisplay } from './design/primitives';
import { upcomingCards, useCharacterFonts } from './use-character-fonts';
import { useConfirm } from './use-confirm';
import {
  isRepeatedDifficulty,
  passReducer,
  startPass,
  type PracticeResult,
} from './practice-pass';
import { shuffle } from './practice-cycle';
import { RevealCard, type ReviewCard } from './RevealCard';

type Deck = {
  action: 'deck';
  /** The Monday this deck's week started. */
  week: string;
  periodId?: string | null;
  cards: (ReviewCard & { learned: boolean; recent: PracticeResult[] })[];
  track: Track;
  pronunciation: PronunciationSystem;
};
type NoDeck = {
  action: 'timezone_required' | 'lesson_first' | 'unavailable' | 'empty';
};
type Pass = {
  operationId: string;
  week: string;
  periodId?: string | null;
  attempts: Attempt[];
};
type Decision = 'send_back' | 'keep_practicing';
type Attempt = {
  characterId: string;
  result: PracticeResult;
  decision?: Decision;
};
type Prompt = { attempt: Attempt; glyph: string; choice?: Decision };

const batchSize = 10;

const unavailable = {
  timezone_required: 'Set your time zone on Home first.',
  lesson_first:
    'Finish today’s lesson first. Its characters will be ready to practice here afterward.',
  unavailable: 'Curriculum is temporarily unavailable.',
  empty: 'There are no characters to practice this week.',
};

export function WeekPractice({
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
  const { confirm, dialog } = useConfirm();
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
  const saving = useRef<Promise<boolean> | null>(null);
  const batch = useRef<Attempt[]>([]);
  const windows = useRef(new Map<string, PracticeResult[]>());
  const learned = useRef(new Set<string>());
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [deciding, setDeciding] = useState(false);
  const promptHeading = useRef<HTMLHeadingElement>(null);
  const prompted = prompt?.attempt;
  const ready = deck?.action === 'deck' ? deck : null;
  const finished = ready !== null && answers.length === ready.cards.length;

  useCharacterFonts(
    ready?.cards
      .slice(answers.length, answers.length + upcomingCards)
      .map(({ glyph }) => glyph)
      .join('') ?? '',
    ready?.track,
  );

  useEffect(() => heading.current?.focus(), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    requestAccountProcedure<Deck | NoDeck>(
      getToken,
      'getWeekDeck',
      undefined,
      signal,
    ).then(
      (next) => {
        if (signal.aborted) return;
        if (next.action === 'deck') {
          windows.current = new Map(
            next.cards.map(({ characterId, recent }) => [characterId, recent]),
          );
          learned.current = new Set(
            next.cards
              .filter((card) => card.learned)
              .map(({ characterId }) => characterId),
          );
        }
        setDeck(
          next.action === 'deck'
            ? { ...next, cards: shuffle(next.cards, Math.random) }
            : next,
        );
      },
      () => {
        if (!signal.aborted) setLoadFailed(true);
      },
    );
    return () => controller.abort();
  }, [getToken, attempt]);

  useEffect(() => {
    if (prompted) promptHeading.current?.focus();
    else if (finished) tryAgain.current?.focus();
  }, [finished, prompted]);

  // Passes stay queued with their operation IDs until the server has them, so
  // a retry cannot record a pass twice. The queue keeps sending after exit.
  function savePasses() {
    if (saving.current) return saving.current;
    if (!unsaved.current.length) return Promise.resolve(true);
    async function send() {
      setSaveFailed(false);
      try {
        for (let pass = unsaved.current[0]; pass; pass = unsaved.current[0]) {
          await requestAccountProcedure(getToken, 'recordPass', pass);
          unsaved.current.shift();
        }
        return true;
      } catch {
        setSaveFailed(true);
        return false;
      } finally {
        saving.current = null;
      }
    }
    saving.current = send();
    return saving.current;
  }

  function endBatch() {
    if (ready && batch.current.length)
      unsaved.current.push({
        operationId: v7(),
        week: ready.week,
        ...(ready.periodId === undefined ? {} : { periodId: ready.periodId }),
        attempts: batch.current,
      });
    batch.current = [];
    return savePasses();
  }

  function answer(result: PracticeResult) {
    const card = ready?.cards[answers.length];
    if (!card) return;
    const { characterId, glyph } = card;
    const attempt: Attempt = { characterId, result };
    const recent = [...(windows.current.get(characterId) ?? []), result];
    windows.current.set(characterId, recent.slice(-5));
    batch.current.push(attempt);
    dispatch(result);
    if (
      result === 'missed' &&
      learned.current.has(characterId) &&
      isRepeatedDifficulty(recent)
    ) {
      setSaveFailed(false);
      setPrompt({ attempt, glyph });
    } else if (
      answers.length + 1 === ready.cards.length ||
      batch.current.length >= batchSize
    )
      void endBatch();
  }

  function restart() {
    if (!ready) return;
    const { cards } = ready;
    setDeck({ ...ready, cards: shuffle(cards, Math.random, cards.at(-1)) });
    dispatch('restart');
  }

  async function decide(current: Prompt, choice: Decision) {
    setDeciding(true);
    // After a failed save the batch is already queued with this choice.
    if (!current.choice) {
      current.attempt.decision = choice;
      setPrompt({ ...current, choice });
    }
    const saved = await endBatch();
    setDeciding(false);
    if (!saved) return;
    const { characterId } = current.attempt;
    windows.current.set(characterId, []);
    if (choice === 'send_back') learned.current.delete(characterId);
    setPrompt(null);
  }

  function exit() {
    void endBatch();
    onExit();
  }

  return (
    <div
      className={`lesson-session lesson-session--study${deck?.action === 'empty' ? ' bottom-action' : ''}`}
    >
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
          This Week’s Flashcards
        </h2>
      </div>
      {dialog}
      {!deck ? (
        loadFailed ? (
          <>
            <p role="alert">This Week’s Flashcards could not load.</p>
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
          {deck.action === 'empty' && (
            <Button onClick={onOpenAll}>Go to All Flashcards</Button>
          )}
        </>
      ) : prompt ? (
        <div className="review-card" role="group" aria-labelledby="difficulty">
          <h3 id="difficulty" ref={promptHeading} tabIndex={-1}>
            <CharacterDisplay
              text={prompt.glyph}
              script={
                ready.track === 'mandarin-traditional'
                  ? 'traditional'
                  : 'simplified'
              }
            />{' '}
            keeps slipping away
          </h3>
          <p>
            You’ve missed it three times recently. You can learn it again in an
            upcoming lesson or keep practicing.
          </p>
          {prompt.choice && saveFailed && (
            <p role="alert">Your choice could not be saved. Try again.</p>
          )}
          {prompt.choice !== 'keep_practicing' && (
            <Button
              disabled={deciding}
              onClick={async () => {
                if (await confirm(sendBackQuestion(prompt.glyph)))
                  void decide(prompt, 'send_back');
              }}
            >
              Send back to To-Learn
            </Button>
          )}
          {prompt.choice !== 'send_back' && (
            <Button
              variant="secondary"
              disabled={deciding}
              onClick={() => void decide(prompt, 'keep_practicing')}
            >
              Keep Practicing
            </Button>
          )}
        </div>
      ) : finished ? (
        <div className="review-card bottom-action">
          <p className="review-progress" role="status">
            You’ve gone through all of this week’s characters.
          </p>
          <div className="finish-actions">
            {saveFailed && (
              <>
                <p role="alert">Your answers could not be saved.</p>
                <Button variant="secondary" onClick={() => void savePasses()}>
                  Save again
                </Button>
              </>
            )}
            <Button ref={tryAgain} onClick={restart}>
              Try Again
            </Button>
            <Button variant="secondary" onClick={exit}>
              Return Home
            </Button>
          </div>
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
