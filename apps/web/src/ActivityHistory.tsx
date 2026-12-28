import { useEffect, useRef, useState } from 'react';
import { requestAccountProcedure } from './api';
import { Button } from './design/primitives';

type ActivityDate = {
  date: string;
  weekday: number;
  state: 'completed' | 'missed' | 'open';
};
type ActivityMonth = {
  month: string;
  today: string;
  previousMonth: string | null;
  nextMonth: string | null;
  totalDaysLearned: number;
  dates: ActivityDate[];
};

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const activity = {
  completed: 'Completed',
  missed: 'Missed',
  open: 'No completed lesson',
};
const marks = { completed: '✓', missed: '×', open: '' };
const monthFormat = new Intl.DateTimeFormat('en', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const dateFormat = new Intl.DateTimeFormat('en', {
  dateStyle: 'full',
  timeZone: 'UTC',
});

export function ActivityHistory({
  getToken,
  initialMonth,
  onExit,
}: {
  getToken: () => Promise<string | null>;
  initialMonth: string;
  onExit: () => void;
}) {
  const [month, setMonth] = useState(initialMonth);
  const [data, setData] = useState<ActivityMonth | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), [month]);

  useEffect(() => {
    const controller = new AbortController();
    requestAccountProcedure<ActivityMonth>(
      getToken,
      'getActivityMonth',
      { month },
      controller.signal,
    ).then(
      (result) => {
        if (!controller.signal.aborted) setData(result);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [getToken, month, attempt]);

  const current = data?.month === month ? data : null;
  function move(next: string | null) {
    if (!next) return;
    setFailed(false);
    setMonth(next);
  }

  return (
    <section
      className="learning-home activity-history"
      aria-labelledby="history-title"
    >
      <div className="home-title">
        <h2 id="history-title" ref={heading} tabIndex={-1}>
          Activity history
        </h2>
        <Button variant="secondary" onClick={onExit}>
          Back to Home
        </Button>
      </div>
      {failed && (
        <div>
          <p role="alert">The calendar could not load.</p>
          <Button
            variant="secondary"
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {current ? (
        <>
          <p>
            {current.totalDaysLearned}{' '}
            {current.totalDaysLearned === 1 ? 'day' : 'days'} learned
          </p>
          <div className="activity-month-nav">
            <Button
              variant="secondary"
              aria-label="Previous month"
              disabled={!current.previousMonth}
              onClick={() => move(current.previousMonth)}
            >
              ‹
            </Button>
            <h3 aria-live="polite">
              {monthFormat.format(new Date(month + '-01'))}
            </h3>
            <Button
              variant="secondary"
              aria-label="Next month"
              disabled={!current.nextMonth}
              onClick={() => move(current.nextMonth)}
            >
              ›
            </Button>
          </div>
          <div className="activity-grid" aria-hidden="true">
            {weekdays.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <ol className="activity-grid" aria-label="Calendar dates">
            {current.dates.map(({ date, weekday, state }, index) => (
              <li
                key={date}
                style={index === 0 ? { gridColumnStart: weekday } : undefined}
              >
                <time
                  dateTime={date}
                  aria-current={date === current.today ? 'date' : undefined}
                  aria-label={
                    dateFormat.format(new Date(date)) + ', ' + activity[state]
                  }
                  data-state={state}
                >
                  <span>{Number(date.slice(-2))}</span>
                  <span aria-hidden="true">{marks[state]}</span>
                </time>
              </li>
            ))}
          </ol>
          <p className="activity-legend">✓ Completed · × Missed</p>
        </>
      ) : (
        !failed && <p role="status">Loading calendar…</p>
      )}
    </section>
  );
}
