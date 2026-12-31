import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { v7 } from 'uuid';
import {
  AccountRequestError,
  requestAccountProcedure,
  type Track,
  type PronunciationSystem,
} from './api';
import { Button, Card, ProgressIndicator } from './design/primitives';
import { isReadingGoalsPreview } from './reading-goals-preview';
import { ActivityHistory } from './ActivityHistory';
import { LessonSession, type LessonSessionData } from './LessonSession';
import { AllFlashcards } from './AllFlashcards';
import { FlashcardStackIcon } from './FlashcardStackIcon';
import { GearIcon } from './GearIcon';
import { ReminderOffer } from './ReminderOffer';
import { FinishedMilestones } from './FinishedMilestones';
import { WeekPractice } from './WeekPractice';
import { LearningSettings } from './LearningSettings';

type Profile = {
  track: Track;
  pronunciation: PronunciationSystem;
  start: string;
  target: string;
  pace: number;
};

type Dashboard = { profile: Profile } & (
  | { action: 'timezone_required' }
  | {
      action: 'start' | 'resume' | 'completed' | 'unavailable' | 'empty';
      timezone: string;
      localDate: string;
      serverNow: string;
      nextUnlock: string;
      completedLessonId?: string;
      pendingAchievementLessonId?: string;
      hasFinishedMilestones: boolean;
      week: {
        date: string;
        weekday: number;
        current: boolean;
        state: 'completed' | 'missed' | 'open';
      }[];
      progress: {
        learned: number;
        target: number;
        milestones: { id: string; goal: string; remaining: number }[];
        levels?: { label: string; learned: number; target: number }[];
      } | null;
    }
);

type Today =
  { action: 'timezone_required' | 'unavailable' | 'empty' } | LessonSessionData;

const weekdays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const activity = {
  completed: 'Completed',
  missed: 'Missed',
  open: 'No completed lesson',
};
const icons = { completed: '✓', missed: '×', open: '·' };
const actionText = {
  completed: 'Completed',
  unavailable: 'Curriculum is temporarily unavailable.',
  empty: 'No new characters are waiting in your queue.',
};

function detectTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function charactersCount(count: number) {
  return `${count} ${count === 1 ? 'character' : 'characters'}`;
}

function unlockCountdown(seconds: number) {
  return (
    Math.floor(seconds / 3600) +
    'h ' +
    (Math.floor(seconds / 60) % 60) +
    'm ' +
    (seconds % 60) +
    's'
  );
}

export function HomeSkeleton({
  headerSlot,
}: {
  headerSlot: HTMLElement | null;
}) {
  return (
    <div
      className="learning-home home-dashboard home-skeleton"
      role="status"
      aria-label="Loading Unwash"
    >
      {headerSlot &&
        createPortal(
          <div
            className="design-button design-button--secondary home-settings home-skeleton-control"
            aria-hidden="true"
          >
            <GearIcon />
          </div>,
          headerSlot,
        )}
      <Card>
        <div className="home-progress-title">
          <div className="home-skeleton-title">
            <span className="home-skeleton-line home-skeleton-progress-title" />
          </div>
          <div className="home-plan">
            <span className="home-skeleton-line home-skeleton-plan" />
          </div>
        </div>
        <div className="design-progress">
          <div>
            <span className="home-skeleton-line home-skeleton-count" />
          </div>
          <div className="home-skeleton-bar" />
        </div>
        <div className="home-levels">
          <div>
            <span className="home-skeleton-line home-skeleton-plan" />
          </div>
          <div>
            <span className="home-skeleton-line home-skeleton-plan" />
          </div>
        </div>
        <div className="home-next-milestone">
          <div className="home-plan">
            <span className="home-skeleton-line home-skeleton-plan" />
          </div>
          <p>
            <span className="home-skeleton-line home-skeleton-plan" />
          </p>
          <p>
            <span className="home-skeleton-line home-skeleton-count" />
          </p>
        </div>
      </Card>
      <Card>
        <div className="home-title">
          <div className="home-skeleton-title">
            <span className="home-skeleton-line home-skeleton-week-title" />
          </div>
          <div className="design-button design-button--secondary home-skeleton-control">
            <span className="home-skeleton-line home-skeleton-history" />
          </div>
        </div>
        <div className="home-week">
          {weekdays.map((day) => (
            <div className="home-skeleton-weekday" key={day}>
              <div>
                <span className="home-skeleton-line home-skeleton-weekday-label" />
              </div>
              <div className="home-day">
                <div>
                  <span className="home-skeleton-line home-skeleton-date" />
                </div>
                <div>
                  <span className="home-skeleton-line home-skeleton-mark" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card className="home-today">
        <div className="home-skeleton-title">
          <span className="home-skeleton-line home-skeleton-lesson-title" />
        </div>
        <div className="design-button design-button--primary home-skeleton-control">
          <span className="home-skeleton-line home-skeleton-start" />
        </div>
      </Card>
      <div className="home-feature-links">
        {[2, 5].map((cards) => (
          <div
            className="design-button design-button--secondary home-skeleton-control"
            key={cards}
          >
            <FlashcardStackIcon cards={cards} />
            <div>
              <span
                className={
                  cards === 2
                    ? 'home-skeleton-line home-skeleton-plan'
                    : 'home-skeleton-line home-skeleton-start'
                }
              />{' '}
              <br className="phone-break" />
              <span className="home-skeleton-line home-skeleton-flashcard-label" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LearningHome({
  getToken,
  onAccountChange,
  accountId,
  onLessonDirty,
  accountData,
  headerSlot,
  signOut,
}: {
  getToken: () => Promise<string | null>;
  onAccountChange: () => void;
  accountId: string;
  onLessonDirty: (dirty: boolean) => void;
  accountData?: React.ReactNode;
  /** Where the page header shows this screen's Settings button. */
  headerSlot: HTMLElement | null;
  signOut: React.ReactNode;
}) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [lesson, setLesson] = useState<Extract<
    Today,
    { action: 'lesson' }
  > | null>(null);
  const [view, setView] = useState<
    'week' | 'all' | 'history' | 'finished' | 'settings' | null
  >(() => {
    if (
      import.meta.env.DEV &&
      import.meta.env.VITE_UNWASH_MANUAL_SCENARIOS === '1'
    ) {
      const destination = new URLSearchParams(window.location.search).get(
        'scenarioView',
      );
      if (destination === 'week') return destination;
    }
    return null;
  });
  const [issue, setIssue] = useState('');
  const [busy, setBusy] = useState(false);
  const [zone, setZone] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const heading = useRef<HTMLHeadingElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const historyButton = useRef<HTMLButtonElement>(null);
  const finishedButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef<'settings' | 'history' | 'finished' | null>(null);
  const zoneOperation = useRef<{
    timezone: string;
    operationId: string;
  } | null>(null);
  const storageKey = 'unwash.daily-start.' + accountId;
  const [pendingStart, setPendingStart] = useState(() =>
    Boolean(sessionStorage.getItem(storageKey)),
  );
  const operation = useRef<string | null>(null);
  const activeRequest = useRef(false);
  const dashboardLoaded = dashboard !== null;

  const saveTimezone = useCallback(
    async (timezone: string, signal?: AbortSignal) => {
      if (zoneOperation.current?.timezone !== timezone) {
        zoneOperation.current = { timezone, operationId: v7() };
      }
      await requestAccountProcedure(
        getToken,
        'setInitialTimezone',
        zoneOperation.current,
        signal,
      );
      zoneOperation.current = null;
    },
    [getToken],
  );

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      let next = await requestAccountProcedure<Dashboard>(
        getToken,
        'getDashboard',
        undefined,
        signal,
      );
      if (next.action === 'timezone_required') {
        const detected = detectTimezone();
        if (detected) {
          try {
            await saveTimezone(detected, signal);
            next = await requestAccountProcedure<Dashboard>(
              getToken,
              'getDashboard',
              undefined,
              signal,
            );
          } catch (error) {
            if (!(error instanceof AccountRequestError) || error.status !== 400)
              throw error;
          }
        }
      }
      if (!signal.aborted) setDashboard(next);
    }
    void load().catch(() => {
      if (!signal.aborted)
        setIssue('Home could not load. Try again to continue.');
    });
    return () => controller.abort();
  }, [getToken, revision, saveTimezone]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('focus', refreshWhenVisible);
    return () => {
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('focus', refreshWhenVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!dashboardLoaded || view || lesson) return;
    if (restoreFocus.current) {
      const buttons = {
        settings: settingsButton,
        history: historyButton,
        finished: finishedButton,
      };
      buttons[restoreFocus.current].current?.focus();
      restoreFocus.current = null;
    } else {
      heading.current?.focus();
    }
  }, [dashboardLoaded, lesson, view]);

  useEffect(() => {
    if (!dashboard || dashboard.action === 'timezone_required') return;
    const deadline =
      performance.now() +
      Date.parse(dashboard.nextUnlock) -
      Date.parse(dashboard.serverNow);
    const update = () =>
      setRemaining(
        Math.max(0, Math.ceil((deadline - performance.now()) / 1000)),
      );
    const initial = window.setTimeout(update, 0);
    const tick = window.setInterval(update, 1000);
    const unlock = window.setTimeout(
      refresh,
      Math.max(0, deadline - performance.now()),
    );
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(initial);
      window.clearTimeout(unlock);
    };
  }, [dashboard, refresh]);

  async function start() {
    if (activeRequest.current) return;
    activeRequest.current = true;
    setBusy(true);
    setIssue('');
    try {
      operation.current ??= sessionStorage.getItem(storageKey) ?? v7();
      sessionStorage.setItem(storageKey, operation.current);
      setPendingStart(true);
      const result = await requestAccountProcedure<Today>(
        getToken,
        'getToday',
        { operationId: operation.current },
      );
      operation.current = null;
      sessionStorage.removeItem(storageKey);
      setPendingStart(false);
      if (result.action === 'lesson') setLesson(result);
      refresh();
    } catch (error) {
      if (
        error instanceof AccountRequestError &&
        ['OPERATION_ID_EXPIRED', 'OPERATION_ID_CONFLICT'].includes(
          error.appCode ?? '',
        )
      ) {
        operation.current = null;
        sessionStorage.removeItem(storageKey);
        setPendingStart(false);
        refresh();
      }
      setIssue('The lesson could not open. Try again.');
    } finally {
      activeRequest.current = false;
      setBusy(false);
    }
  }

  async function viewSummary(lessonId: string) {
    if (activeRequest.current) return;
    activeRequest.current = true;
    setBusy(true);
    setIssue('');
    try {
      const session = await requestAccountProcedure<LessonSessionData>(
        getToken,
        'getSession',
        { lessonId },
      );
      if (session.lesson.completed) setLesson(session);
    } catch {
      setIssue('The lesson summary could not open. Try again.');
    } finally {
      activeRequest.current = false;
      setBusy(false);
    }
  }

  if (!dashboard)
    return issue ? (
      <Card>
        <p role="alert">{issue}</p>
        <Button onClick={onAccountChange}>Try again</Button>
        {signOut}
      </Card>
    ) : (
      <HomeSkeleton headerSlot={headerSlot} />
    );

  if (lesson)
    return (
      <LessonSession
        key={lesson.lesson.id}
        initial={lesson}
        getToken={getToken}
        onDirty={onLessonDirty}
        onExit={() => {
          setLesson(null);
          setDashboard(null);
          refresh();
        }}
      />
    );

  if (view === 'all')
    return (
      <AllFlashcards
        getToken={getToken}
        onExit={() => {
          setView(null);
          refresh();
        }}
      />
    );

  if (view === 'week')
    return (
      <WeekPractice
        getToken={getToken}
        onExit={() => setView(null)}
        onOpenAll={() => setView('all')}
        onOpenLesson={() => {
          setView(null);
          void start();
        }}
      />
    );

  if (view === 'settings')
    return (
      <Card>
        <LearningSettings
          getToken={getToken}
          accountId={accountId}
          accountData={
            <>
              {signOut}
              {accountData}
            </>
          }
          effectiveTimezone={
            dashboard.action === 'timezone_required' ? null : dashboard.timezone
          }
          onExit={() => {
            restoreFocus.current = 'settings';
            setView(null);
            refresh();
          }}
        />
      </Card>
    );

  if (view === 'history' && dashboard.action !== 'timezone_required')
    return (
      <Card>
        <ActivityHistory
          getToken={getToken}
          initialMonth={dashboard.localDate.slice(0, 7)}
          onExit={() => {
            restoreFocus.current = 'history';
            setView(null);
          }}
        />
      </Card>
    );

  if (view === 'finished')
    return (
      <Card>
        <FinishedMilestones
          getToken={getToken}
          onExit={() => {
            restoreFocus.current = 'finished';
            setView(null);
          }}
        />
      </Card>
    );

  const { profile } = dashboard;
  const progress =
    dashboard.action === 'timezone_required' ? null : dashboard.progress;
  const nextMilestone = progress?.milestones.find(
    ({ remaining }) => remaining > 0,
  );
  return (
    <div className="learning-home home-dashboard">
      {headerSlot &&
        createPortal(
          <Button
            ref={settingsButton}
            variant="secondary"
            className="home-settings"
            disabled={busy}
            aria-label="Settings"
            onClick={() => setView('settings')}
          >
            <GearIcon />
          </Button>,
          headerSlot,
        )}
      <Card headingId="home-progress">
        <div className="home-progress-title">
          <h2 id="home-progress" ref={heading} tabIndex={-1}>
            Progress
          </h2>
          <p className="home-plan">
            {profile.start} to {profile.target}
          </p>
        </div>
        {progress && (
          <>
            {progress.target > 0 ? (
              <ProgressIndicator
                value={progress.learned}
                max={progress.target}
                label="Characters learned"
                showPercent
                valueText={
                  progress.learned +
                  ' / ' +
                  progress.target +
                  ' characters learned'
                }
              />
            ) : (
              <p>0 / 0 characters learned</p>
            )}
            {progress.levels && progress.levels.length > 1 && (
              <ul className="home-levels" aria-label="Characters by level">
                {progress.levels.map(({ label, learned, target }) => (
                  <li key={label}>
                    {label}: {learned} / {target}
                  </li>
                ))}
              </ul>
            )}
            {nextMilestone && (
              <div className="home-next-milestone">
                <h3>Next milestone</h3>
                <p>{nextMilestone.goal}</p>
                <p>{charactersCount(nextMilestone.remaining)} to go</p>
              </div>
            )}
          </>
        )}
        <div className="home-milestone-links">
          {progress &&
            (progress.milestones.length > 1 ||
              (progress.milestones.length === 1 && !nextMilestone)) && (
              <details className="home-milestone-path">
                <summary>
                  {nextMilestone
                    ? `All milestones (${progress.milestones.length})`
                    : 'All milestones reached'}
                </summary>
                <ol
                  className="home-milestones"
                  aria-label="Prioritized milestones"
                >
                  {progress.milestones.map(({ id, goal, remaining }) => (
                    <li key={id} data-reached={remaining === 0 || undefined}>
                      <span>{goal}</span>
                      <small>
                        {remaining === 0
                          ? 'Reached ✓'
                          : `${charactersCount(remaining)} left`}
                      </small>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          {dashboard.action !== 'timezone_required' &&
            dashboard.hasFinishedMilestones && (
              <Button
                ref={finishedButton}
                variant="secondary"
                className="home-finished"
                disabled={busy}
                onClick={() => {
                  setIssue('');
                  setView('finished');
                }}
              >
                Finished milestones
              </Button>
            )}
        </div>
      </Card>
      {dashboard.action === 'timezone_required' ? (
        <Card>
          <form
            className="preference-form"
            onSubmit={(event) => {
              event.preventDefault();
              setBusy(true);
              setIssue('');
              void saveTimezone(zone.trim())
                .then(refresh)
                .catch((error: unknown) => {
                  setIssue(
                    error instanceof AccountRequestError && error.status === 400
                      ? 'Choose a valid time zone such as America/Vancouver.'
                      : 'The time zone could not be saved. Try again.',
                  );
                })
                .finally(() => setBusy(false));
            }}
          >
            <label htmlFor="learning-timezone">Time zone</label>
            <input
              id="learning-timezone"
              name="timezone"
              list="learning-timezones"
              placeholder="America/Vancouver"
              required
              maxLength={100}
              value={zone}
              onChange={(event) => setZone(event.target.value)}
            />
            <datalist id="learning-timezones">
              {['UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])].map(
                (value) => (
                  <option key={value} value={value} />
                ),
              )}
            </datalist>
            <Button type="submit" disabled={busy}>
              Save time zone
            </Button>
          </form>
        </Card>
      ) : (
        <>
          <Card headingId="home-activity">
            <div className="home-title">
              <h2 id="home-activity">This week</h2>
              <Button
                ref={historyButton}
                variant="secondary"
                disabled={busy}
                onClick={() => setView('history')}
              >
                Activity history
              </Button>
            </div>
            <ul className="home-week">
              {dashboard.week.map(({ date, weekday, state, current }) => (
                <li key={date}>
                  <time
                    dateTime={date}
                    aria-current={current ? 'date' : undefined}
                    aria-label={weekdays[weekday - 1] + ', ' + activity[state]}
                    data-state={state}
                  >
                    <span>{weekdays[weekday - 1]?.slice(0, 3)}</span>
                    <span className="home-day">
                      <span>{Number(date.slice(-2))}</span>
                      <span aria-hidden="true">{icons[state]}</span>
                    </span>
                  </time>
                </li>
              ))}
            </ul>
          </Card>
          <Card headingId="home-today" className="home-today">
            <div className="home-progress-title">
              <h2 id="home-today">Today’s Lesson</h2>
              {dashboard.action === 'completed' && !pendingStart && (
                <p className="home-plan">{actionText.completed}</p>
              )}
            </div>
            {dashboard.action === 'start' ||
            dashboard.action === 'resume' ||
            pendingStart ? (
              <Button onClick={() => void start()} disabled={busy}>
                {busy
                  ? 'Opening…'
                  : dashboard.action === 'start'
                    ? 'Start'
                    : dashboard.action === 'resume'
                      ? 'Resume Lesson'
                      : 'Retry opening lesson'}
              </Button>
            ) : (
              dashboard.action !== 'completed' && (
                <p>{actionText[dashboard.action]}</p>
              )
            )}
            {dashboard.action === 'completed' && (
              <>
                <p>Next lesson unlocks in {unlockCountdown(remaining)}.</p>
                {dashboard.completedLessonId && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      void viewSummary(dashboard.completedLessonId!)
                    }
                  >
                    {dashboard.completedLessonId ===
                    dashboard.pendingAchievementLessonId
                      ? 'Continue lesson'
                      : 'View lesson summary'}
                  </Button>
                )}
              </>
            )}
            {dashboard.pendingAchievementLessonId &&
              dashboard.pendingAchievementLessonId !==
                dashboard.completedLessonId && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void viewSummary(dashboard.pendingAchievementLessonId!)
                  }
                >
                  Continue previous lesson
                </Button>
              )}
          </Card>
          <ReminderOffer getToken={getToken} accountId={accountId} />
          <div className="home-feature-links">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setIssue('');
                setView('week');
              }}
            >
              <FlashcardStackIcon cards={2} />
              <span>
                This Week’s <br className="phone-break" />
                Flashcards
              </span>
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setIssue('');
                setView('all');
              }}
            >
              <FlashcardStackIcon cards={5} />
              <span>
                All <br className="phone-break" />
                Flashcards
              </span>
            </Button>
          </div>
        </>
      )}
      {isReadingGoalsPreview() && (
        <section aria-label="Reading goals preview">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setIssue('');
              try {
                const token = await getToken();
                const result = await fetch('/api/__fixtures/advance', {
                  method: 'POST',
                  headers: { Authorization: 'Bearer ' + token },
                });
                if (result.status === 409) {
                  setIssue('You reached the end of the preview week.');
                } else if (!result.ok) {
                  throw new Error('Could not advance preview day.');
                } else {
                  refresh();
                }
              } catch {
                setIssue('The preview could not advance. Try again.');
              } finally {
                setBusy(false);
              }
            }}
          >
            Advance preview day
          </Button>
        </section>
      )}
      {issue && <p role="alert">{issue}</p>}
    </div>
  );
}
