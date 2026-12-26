import { useEffect, useRef, useState } from 'react';
import { v7 } from 'uuid';
import {
  AccountRequestError,
  requestAccountProcedure,
  type PronunciationSystem,
  type Track,
} from './api';
import { Button } from './design/primitives';
import { Warmup, type WarmupCard } from './Warmup';
import { Learn, type TeachingCard } from './Learn';
import { LockInReview } from './LockInReview';
import type { ReviewCard } from './RevealCard';
import { ContextReading } from './ContextReading';
import { LessonSummary, type SummaryCard } from './LessonSummary';
import {
  MilestoneAchievement,
  type EarnedMilestone,
} from './MilestoneAchievement';
import type { ReadingSentence } from './reading-spans';

const sections = ['warmup', 'learn', 'review', 'read'] as const;
type Section = (typeof sections)[number];
const sectionNames = {
  warmup: 'Warmup',
  learn: 'Learn',
  review: 'Review',
  read: 'Read',
};
type Checkpoint = { section: Section; revision: string | null };
type Move =
  | { action: 'complete_warmup'; requeue: string[] }
  | { action: 'complete_learn' }
  | { action: 'complete_review' }
  | { action: 'finish'; unknown: string[] }
  | { action: 'already_know'; characterId: string }
  | { action: 'back'; section: Section; confirmed: true };

export type LessonSessionData = {
  action: 'lesson';
  lesson: Checkpoint & { id: string; localDate: string; completed: boolean };
  items: { characterId: string; position: number }[];
  warmup: WarmupCard[];
  teaching: TeachingCard[];
  review: ReviewCard[];
  reading: ReadingSentence[];
  summary: SummaryCard[] | null;
  achievementPending: boolean;
  track: Track;
  pronunciation: PronunciationSystem;
};

export function LessonSession({
  initial,
  getToken,
  onExit,
  onDirty,
}: {
  initial: LessonSessionData;
  getToken: () => Promise<string | null>;
  onExit: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const [session, setSession] = useState(initial);
  const {
    lesson,
    items,
    warmup,
    teaching,
    review,
    reading,
    summary,
    track,
    pronunciation,
  } = session;
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState('');
  const [issue, setIssue] = useState('');
  const [achievements, setAchievements] = useState<EarnedMilestone[]>([]);
  const [sectionReset, setSectionReset] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const current = sections.indexOf(lesson.section);
  const studying = lesson.section !== 'warmup';
  const achievementKey = 'unwash.achievement-claim.' + lesson.id;

  useEffect(() => {
    heading.current?.focus();
  }, [lesson.section, lesson.completed, sectionReset, achievements]);

  async function refreshSession() {
    const latest = await requestAccountProcedure<LessonSessionData>(
      getToken,
      'getSession',
      { lessonId: lesson.id },
    );
    setSession(latest);
  }

  async function move(input: Move) {
    if (inFlight.current) return;
    inFlight.current = true;
    const key = JSON.stringify([lesson.revision, input]);
    const operationId =
      pending.current?.key === key ? pending.current.id : v7();
    pending.current = { key, id: operationId };
    setWorking(true);
    setNotice('');
    setIssue('');
    try {
      const command = {
        operationId,
        lessonId: lesson.id,
        revision: lesson.revision,
      };
      if (input.action === 'already_know') {
        const { replacementId } = await requestAccountProcedure<{
          replacementId: string | null;
        }>(getToken, 'markAlreadyKnown', {
          ...command,
          characterId: input.characterId,
        });
        await refreshSession();
        setNotice(
          replacementId
            ? 'Marked as learned. A replacement was added to this lesson.'
            : 'Marked as learned. No eligible replacement is available.',
        );
      } else if (input.action === 'finish') {
        await requestAccountProcedure(getToken, 'completeContextReading', {
          ...command,
          unknown: input.unknown,
        });
        await refreshSession();
      } else {
        await requestAccountProcedure<Checkpoint>(getToken, 'moveCheckpoint', {
          ...command,
          ...input,
        });
        await refreshSession();
      }
      pending.current = null;
    } catch (error) {
      if (
        error instanceof AccountRequestError &&
        (error.status === 409 || error.appCode === 'OPERATION_ID_EXPIRED')
      ) {
        pending.current = null;
        try {
          await refreshSession();
          setSectionReset((count) => count + 1);
          setNotice(
            'Lesson progress was refreshed. You can continue from this section.',
          );
        } catch {
          setIssue('Lesson progress could not load. Try again.');
        }
      } else {
        setIssue('Lesson progress could not be saved. Try again.');
      }
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  }

  async function continueToAchievement() {
    if (inFlight.current) return;
    inFlight.current = true;
    setWorking(true);
    setIssue('');
    try {
      const operationId = sessionStorage.getItem(achievementKey) ?? v7();
      sessionStorage.setItem(achievementKey, operationId);
      const result = await requestAccountProcedure<{
        achievements: EarnedMilestone[];
      }>(getToken, 'claimAchievement', { lessonId: lesson.id, operationId });
      sessionStorage.removeItem(achievementKey);
      setSession((current) => ({ ...current, achievementPending: false }));
      setAchievements(result.achievements);
    } catch (error) {
      if (
        error instanceof AccountRequestError &&
        ['OPERATION_ID_EXPIRED', 'OPERATION_ID_CONFLICT'].includes(
          error.appCode ?? '',
        )
      ) {
        sessionStorage.removeItem(achievementKey);
        try {
          await refreshSession();
        } catch {
          setIssue('The lesson summary could not load. Try again.');
        }
      } else {
        setIssue('The milestone could not open. Try again.');
      }
    } finally {
      inFlight.current = false;
      setWorking(false);
    }
  }

  if (achievements.length) {
    return (
      <MilestoneAchievement
        achievements={achievements}
        heading={heading}
        onExit={onExit}
      />
    );
  }

  if (lesson.completed) {
    return (
      <LessonSummary
        cards={summary ?? []}
        track={track}
        pronunciation={pronunciation}
        heading={heading}
        onExit={onExit}
        onContinue={
          session.achievementPending || sessionStorage.getItem(achievementKey)
            ? () => void continueToAchievement()
            : undefined
        }
        busy={working}
        issue={issue}
      />
    );
  }

  const exit = (
    <Button
      disabled={working}
      variant="secondary"
      className={studying ? 'lesson-home-icon' : undefined}
      aria-label={studying ? 'Back to Home' : undefined}
      title={studying ? 'Back to Home' : undefined}
      onClick={() => {
        if (
          window.confirm(
            'Exit this lesson? You will restart ' +
              sectionNames[lesson.section] +
              ' when you return. Earlier sections are saved.',
          )
        )
          onExit();
      }}
    >
      {studying ? <span aria-hidden="true" /> : 'Back to Home'}
    </Button>
  );

  return (
    <div
      className={
        studying ? 'lesson-session lesson-session--study' : 'lesson-session'
      }
    >
      <div className="lesson-title">
        {studying && exit}
        <h2>Today’s Lesson</h2>
      </div>
      {!studying && (
        <p>
          {items.length} new characters assigned for{' '}
          <time dateTime={lesson.localDate}>{lesson.localDate}</time>.
        </p>
      )}
      <nav aria-label="Lesson sections">
        <ol className="lesson-sections">
          {sections.map((section, index) => (
            <li
              key={section}
              aria-current={index === current ? 'step' : undefined}
            >
              {index < current ? (
                <Button
                  variant="secondary"
                  disabled={working}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Go back to ' +
                          sectionNames[section] +
                          '? You will restart that section and lose progress beyond it.',
                      )
                    ) {
                      void move({ action: 'back', section, confirmed: true });
                    }
                  }}
                >
                  {sectionNames[section]}
                </Button>
              ) : studying && section === lesson.section ? (
                <h3 ref={heading} tabIndex={-1}>
                  {sectionNames[section]}
                </h3>
              ) : (
                sectionNames[section]
              )}
            </li>
          ))}
        </ol>
      </nav>
      {!studying && (
        <h3 ref={heading} tabIndex={-1}>
          {sectionNames[lesson.section]}
        </h3>
      )}
      {lesson.section === 'warmup' ? (
        <Warmup
          key={lesson.revision}
          cards={warmup}
          track={track}
          pronunciation={pronunciation}
          busy={working}
          onDirty={onDirty}
          onComplete={(requeue) =>
            void move({
              action: 'complete_warmup',
              requeue: [...requeue].sort(),
            })
          }
        />
      ) : lesson.section === 'learn' ? (
        <Learn
          key={sectionReset}
          cards={teaching ?? []}
          track={track}
          pronunciation={pronunciation}
          busy={working}
          onDirty={onDirty}
          onAlreadyKnow={(characterId) =>
            void move({ action: 'already_know', characterId })
          }
          onAdvance={() => setNotice('')}
          onComplete={() => void move({ action: 'complete_learn' })}
        />
      ) : lesson.section === 'review' ? (
        <LockInReview
          key={`${lesson.revision}:${sectionReset}`}
          cards={review}
          track={track}
          pronunciation={pronunciation}
          busy={working}
          onDirty={onDirty}
          onComplete={() => void move({ action: 'complete_review' })}
        />
      ) : (
        <ContextReading
          key={`${lesson.revision}:${sectionReset}`}
          sentences={reading ?? []}
          track={track}
          busy={working}
          onDirty={onDirty}
          onFinish={(unknown) => void move({ action: 'finish', unknown })}
        />
      )}
      {issue && <p role="alert">{issue}</p>}
      {notice && <p role="status">{notice}</p>}
      {!studying && exit}
    </div>
  );
}
