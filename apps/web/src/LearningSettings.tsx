import { useEffect, useRef, useState, type ReactNode } from 'react';
import { v7 } from 'uuid';
import { AccountRequestError, requestAccountProcedure } from './api';
import { Credits } from './Credits';
import { Button } from './design/primitives';

type TimezoneSettings = {
  timezone: string | null;
  pending: { timezone: string; effectiveAt: string } | null;
};
type Milestone = { id: string; goal: string };
type Settings = TimezoneSettings & {
  pace: number;
  ranking: {
    releaseId: string;
    milestones: Milestone[];
    hasNewMilestones?: boolean;
  } | null;
};
type Save =
  | { procedure: 'updateBundleSize'; input: { pace: number } }
  | {
      procedure: 'reorderMilestones';
      input: { releaseId: string; ranking: string[] };
    }
  | { procedure: 'updateTimezone'; input: { timezone: string } };

const knownErrors: Record<string, string> = {
  INVALID_TIMEZONE: 'Enter a named time zone, such as America/Vancouver.',
  TIMEZONE_REQUIRED: 'Set your initial time zone on Home first.',
  TIMEZONE_CHANGE_PENDING: 'A time zone change is already scheduled.',
  TIMEZONE_CHANGE_RATE_LIMITED: 'Wait 24 hours between time zone changes.',
  STALE_MILESTONE_RELEASE:
    'The curriculum changed. Review the updated milestone order before saving.',
  OPERATION_ID_EXPIRED:
    'The save expired. Review your current settings before trying again.',
};

export function LearningSettings({
  getToken,
  effectiveTimezone,
  onExit,
  accountData,
}: {
  getToken: () => Promise<string | null>;
  effectiveTimezone: string | null;
  onExit: () => void;
  accountData?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const pendingSave = useRef<{ key: string; operationId: string } | null>(null);
  const activeSave = useRef(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [pace, setPace] = useState(5);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [timezone, setTimezone] = useState('');
  const [attempt, reload] = useState(0);
  const [saving, setSaving] = useState<Save['procedure'] | null>(null);
  const [issue, setIssue] = useState('');
  const [notice, setNotice] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [zoneList] = useState(() => Intl.supportedValuesOf('timeZone'));

  useEffect(() => heading.current?.focus(), []);

  useEffect(() => {
    const controller = new AbortController();
    requestAccountProcedure<Settings>(
      getToken,
      'getSettings',
      undefined,
      controller.signal,
    ).then(
      (next) => {
        if (controller.signal.aborted) return;
        setSettings(next);
        setPace(next.pace);
        setMilestones(next.ranking?.milestones ?? []);
        setTimezone(next.pending?.timezone ?? next.timezone ?? '');
        setLoadFailed(false);
      },
      () => {
        if (!controller.signal.aborted) setLoadFailed(true);
      },
    );
    return () => controller.abort();
  }, [getToken, attempt, effectiveTimezone]);

  async function save(command: Save) {
    if (!settings || activeSave.current) return;
    const key = JSON.stringify(command);
    if (pendingSave.current?.key !== key)
      pendingSave.current = { key, operationId: v7() };
    const input = {
      ...command.input,
      operationId: pendingSave.current.operationId,
    };
    activeSave.current = true;
    setSaving(command.procedure);
    setIssue('');
    setNotice('');
    try {
      if (command.procedure === 'updateBundleSize') {
        const result = await requestAccountProcedure<{ pace: number }>(
          getToken,
          command.procedure,
          input,
        );
        setSettings({ ...settings, pace: result.pace });
        setPace(result.pace);
        setNotice('Daily lesson size saved.');
      } else if (command.procedure === 'reorderMilestones') {
        const result = await requestAccountProcedure<{
          releaseId: string;
          ranking: string[];
        }>(getToken, command.procedure, input);
        const byId = new Map(milestones.map((item) => [item.id, item]));
        const saved = result.ranking.map((id) => byId.get(id)!);
        setSettings({
          ...settings,
          ranking: { releaseId: result.releaseId, milestones: saved },
        });
        setMilestones(saved);
        setNotice('Milestone order saved.');
      } else {
        const result = await requestAccountProcedure<TimezoneSettings>(
          getToken,
          command.procedure,
          input,
        );
        setSettings({ ...settings, ...result });
        setTimezone(result.pending?.timezone ?? result.timezone ?? '');
        setNotice(
          result.pending
            ? 'Time zone change scheduled.'
            : 'Your time zone is current.',
        );
      }
      pendingSave.current = null;
    } catch (error) {
      const code =
        error instanceof AccountRequestError
          ? error.appCode === 'OPERATION_ID_EXPIRED'
            ? error.appCode
            : error.detail
          : undefined;
      setIssue(
        (code && knownErrors[code]) ||
          'Settings could not be saved. Try again.',
      );
      if (
        code &&
        [
          'OPERATION_ID_EXPIRED',
          'STALE_MILESTONE_RELEASE',
          'TIMEZONE_CHANGE_PENDING',
        ].includes(code)
      ) {
        pendingSave.current = null;
        setSettings(null);
        reload((value) => value + 1);
      }
    } finally {
      activeSave.current = false;
      setSaving(null);
    }
  }

  function move(index: number, offset: number) {
    const next = [...milestones];
    const target = index + offset;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setMilestones(next);
    setNotice(`${next[target]!.goal} moved to position ${target + 1}.`);
  }

  const orderChanged =
    settings?.ranking?.hasNewMilestones ||
    milestones.some(
      ({ id }, index) => id !== settings?.ranking?.milestones[index]?.id,
    );
  const pending = settings?.pending;
  return (
    <section
      className="learning-home learning-settings"
      aria-labelledby="settings-title"
    >
      <div className="home-title">
        <h2 id="settings-title" ref={heading} tabIndex={-1}>
          Settings
        </h2>
        <Button variant="secondary" onClick={onExit} disabled={saving !== null}>
          Back to Home
        </Button>
      </div>
      {loadFailed && (
        <>
          <p role="alert">Settings could not load.</p>
          <Button
            variant="secondary"
            onClick={() => {
              setLoadFailed(false);
              reload((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </>
      )}
      {settings ? (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save({ procedure: 'updateBundleSize', input: { pace } });
            }}
          >
            <label htmlFor="settings-pace">New characters per lesson</label>
            <select
              id="settings-pace"
              value={pace}
              onChange={(event) => setPace(Number(event.target.value))}
              disabled={saving !== null}
            >
              {[5, 6, 7, 8, 9, 10].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <p>Changes apply to future lessons.</p>
            <Button
              type="submit"
              disabled={saving !== null || pace === settings.pace}
            >
              Save lesson size
            </Button>
          </form>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (settings.ranking)
                void save({
                  procedure: 'reorderMilestones',
                  input: {
                    releaseId: settings.ranking.releaseId,
                    ranking: milestones.map(({ id }) => id),
                  },
                });
            }}
          >
            <h3>Milestone order</h3>
            {settings.ranking?.hasNewMilestones && (
              <p>
                New reading goals are available. Save this order to add them to
                your plan.
              </p>
            )}
            {settings.ranking && milestones.length ? (
              <>
                <ol className="settings-ranking">
                  {milestones.map(({ id, goal }, index) => (
                    <li key={id}>
                      <span>{goal}</span>
                      <div>
                        <Button
                          type="button"
                          variant="secondary"
                          aria-label={`Move ${goal} up`}
                          disabled={saving !== null || index === 0}
                          onClick={() => move(index, -1)}
                        >
                          ↑
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          aria-label={`Move ${goal} down`}
                          disabled={
                            saving !== null || index === milestones.length - 1
                          }
                          onClick={() => move(index, 1)}
                        >
                          ↓
                        </Button>
                      </div>
                    </li>
                  ))}
                </ol>
                <Button
                  type="submit"
                  disabled={saving !== null || !orderChanged}
                >
                  Save milestone order
                </Button>
              </>
            ) : (
              <p>
                {settings.ranking
                  ? 'No milestones are available for your level range.'
                  : 'Milestones are temporarily unavailable.'}
              </p>
            )}
          </form>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save({
                procedure: 'updateTimezone',
                input: { timezone: timezone.trim() },
              });
            }}
          >
            <label htmlFor="settings-timezone">Learning time zone</label>
            {settings.timezone ? (
              <>
                <p>Current time zone: {settings.timezone}</p>
                {pending && (
                  <p>
                    Switches to {pending.timezone} on{' '}
                    <time dateTime={pending.effectiveAt}>
                      {new Intl.DateTimeFormat('en', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                        timeZone: pending.timezone,
                      }).format(new Date(pending.effectiveAt))}
                    </time>{' '}
                    in the new time zone.
                  </p>
                )}
                <input
                  id="settings-timezone"
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                  list="settings-timezones"
                  maxLength={100}
                  required
                  disabled={saving !== null || Boolean(pending)}
                  autoComplete="off"
                />
                <datalist id="settings-timezones">
                  {zoneList.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                <Button
                  type="submit"
                  disabled={
                    saving !== null ||
                    Boolean(pending) ||
                    !timezone.trim() ||
                    timezone.trim() === settings.timezone
                  }
                >
                  Schedule time zone change
                </Button>
              </>
            ) : (
              <p>Set your initial time zone on Home.</p>
            )}
          </form>
        </>
      ) : (
        !loadFailed && <p role="status">Loading settings…</p>
      )}
      {issue && <p role="alert">{issue}</p>}
      {notice && <p role="status">{notice}</p>}
      <Credits />
      {accountData}
    </section>
  );
}
