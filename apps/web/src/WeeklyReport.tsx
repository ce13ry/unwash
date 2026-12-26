export type WeeklyReportData = {
  schemaVersion: number;
  weekStart: string;
  weekEnd: string;
  daysPracticed: number;
  charactersLearned: number;
  charactersReviewed: number;
  charactersSentBack: number;
  milestonesReached: { id: string; goal: string }[];
  progress: {
    learned: number;
    target: number;
    next: { id: string; goal: string; remaining: number } | null;
  } | null;
};

const dayFormat = new Intl.DateTimeFormat('en', {
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

export function WeeklyReport({ report }: { report: WeeklyReportData }) {
  const { progress, milestonesReached } = report;
  return (
    <>
      <p>
        <time dateTime={report.weekStart}>
          {dayFormat.format(new Date(report.weekStart))}
        </time>{' '}
        to{' '}
        <time dateTime={report.weekEnd}>
          {dayFormat.format(new Date(report.weekEnd))}
        </time>
      </p>
      <dl className="weekly-report">
        {(
          [
            ['Days practiced', report.daysPracticed],
            ['New characters learned', report.charactersLearned],
            ['Characters reviewed', report.charactersReviewed],
            ['Sent back to To-Learn', report.charactersSentBack],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>Milestone progress</h3>
      <ul>
        {milestonesReached.map(({ id, goal }) => (
          <li key={id}>Milestone reached: {goal}</li>
        ))}
        {progress?.next && (
          <li>
            {progress.next.remaining}{' '}
            {progress.next.remaining === 1 ? 'character' : 'characters'} to the
            next milestone: {progress.next.goal}
          </li>
        )}
        {progress && (
          <li>
            {progress.learned} of {progress.target} characters learned
          </li>
        )}
        {!progress && !milestonesReached.length && (
          <li>Not available for this week.</li>
        )}
      </ul>
    </>
  );
}
