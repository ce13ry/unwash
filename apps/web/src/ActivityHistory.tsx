import { useEffect, useRef, useState } from 'react';
import { requestAccountProcedure } from './api';
import { Button } from './design/primitives';
import { WeeklyReport, type WeeklyReportData } from './WeeklyReport';

type ActivityDate = {
  date: string;
  weekday: number;
  reportWeek: string | null;
  state: 'completed' | 'missed' | 'review' | 'open';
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
  review: 'Review day',
  open: 'No completed lesson',
};
const marks = { completed: '✓', missed: '×', review: '★', open: '' };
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
  const [week, setWeek] = useState<string | null>(null);
  const [report, setReport] = useState<WeeklyReportData | null>(null);
  const [failure, setFailure] = useState<'month' | 'report' | null>(null);
  const [monthAttempt, retryMonth] = useState(0);
  const [reportAttempt, retryReport] = useState(0);
  const [sunday, setSunday] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const reportButton = useRef<HTMLButtonElement>(null);
  const isReport = week !== null;

  useEffect(() => {
    if (!isReport && sunday && reportButton.current) {
      reportButton.current.focus();
    } else {
      heading.current?.focus();
    }
  }, [isReport, month, sunday]);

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
        if (!controller.signal.aborted) setFailure('month');
      },
    );
    return () => controller.abort();
  }, [getToken, month, monthAttempt]);

  useEffect(() => {
    if (!week) return;
    const controller = new AbortController();
    requestAccountProcedure<WeeklyReportData>(
      getToken,
      'getReport',
      { week },
      controller.signal,
    ).then(
      (result) => {
        if (!controller.signal.aborted) setReport(result);
      },
      () => {
        if (!controller.signal.aborted) setFailure('report');
      },
    );
    return () => controller.abort();
  }, [getToken, week, reportAttempt]);

  const current = data?.month === month ? data : null;
  function move(next: string | null) {
    if (!next) return;
    setFailure(null);
    setSunday(null);
    setMonth(next);
  }

  return (
    <section
      className="learning-home activity-history"
      aria-labelledby="history-title"
    >
      <div className="home-title">
        <h2 id="history-title" ref={heading} tabIndex={-1}>
          {isReport ? 'Weekly report' : 'Activity history'}
        </h2>
        <Button
          variant="secondary"
          onClick={
            isReport
              ? () => {
                  setWeek(null);
                  setReport(null);
                  setFailure(null);
                }
              : onExit
          }
        >
          {isReport ? 'Back to calendar' : 'Back to Home'}
        </Button>
      </div>
      {failure && (
        <div>
          <p role="alert">
            {failure === 'month'
              ? 'The calendar could not load.'
              : 'The weekly report could not load.'}
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setFailure(null);
              (failure === 'month' ? retryMonth : retryReport)(
                (value) => value + 1,
              );
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {isReport ? (
        report ? (
          <WeeklyReport report={report} />
        ) : (
          !failure && <p role="status">Loading report…</p>
        )
      ) : current ? (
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
            {current.dates.map(
              ({ date, weekday, state, reportWeek }, index) => {
                const label =
                  dateFormat.format(new Date(date)) +
                  ', ' +
                  (reportWeek ? 'View weekly report' : activity[state]);
                const cell = {
                  'aria-current':
                    date === current.today ? ('date' as const) : undefined,
                  'aria-label': label,
                  'data-state': state,
                };
                const content = (
                  <>
                    <span>{Number(date.slice(-2))}</span>
                    <span aria-hidden="true">{marks[state]}</span>
                  </>
                );
                return (
                  <li
                    key={date}
                    style={
                      index === 0 ? { gridColumnStart: weekday } : undefined
                    }
                  >
                    {reportWeek ? (
                      <button
                        type="button"
                        {...cell}
                        ref={sunday === date ? reportButton : undefined}
                        onClick={() => {
                          setSunday(date);
                          setFailure(null);
                          setWeek(reportWeek);
                        }}
                      >
                        {content}
                      </button>
                    ) : (
                      <time dateTime={date} {...cell}>
                        {content}
                      </time>
                    )}
                  </li>
                );
              },
            )}
          </ol>
          <p className="activity-legend">
            ✓ Completed · × Missed · ★ Sunday review
          </p>
        </>
      ) : (
        !failure && <p role="status">Loading calendar…</p>
      )}
    </section>
  );
}
