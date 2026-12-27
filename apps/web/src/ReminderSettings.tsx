import { useEffect, useState, type ReactNode } from 'react';
import { requestAccountProcedure } from './api';
import { Button } from './design/primitives';
import {
  currentEndpoint,
  formatReminderTime,
  reminderSupport,
  removeDevice,
  subscribeDevice,
  unsubscribeDevice,
  type DeviceState,
} from './reminders';

const times = Array.from({ length: 94 }, (_, index) => index * 15);
const explanations = {
  install:
    'To get reminders on iPhone or iPad, add Unwash to your Home Screen and open it from there.',
  blocked:
    'Notifications are blocked for Unwash. Allow them in your browser or phone settings.',
  unsupported: "Reminders aren't available on this device.",
};

export function ReminderSettings({
  getToken,
  accountId,
  hasTimezone,
}: {
  getToken: () => Promise<string | null>;
  accountId: string;
  hasTimezone: boolean;
}) {
  const [support, setSupport] = useState(reminderSupport);
  const [device, setDevice] = useState<DeviceState | null>(null);
  const [minute, setMinute] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const [notice, setNotice] = useState('');
  const available = support === 'ready' && hasTimezone;

  useEffect(() => {
    if (!available) return;
    const controller = new AbortController();
    const { signal } = controller;
    currentEndpoint()
      .then((endpoint) =>
        requestAccountProcedure<DeviceState>(
          getToken,
          'getDevice',
          { endpoint },
          signal,
        ),
      )
      .then(
        (next) => {
          if (signal.aborted) return;
          setDevice(next);
          setMinute(next.minuteOfDay);
        },
        () => {
          if (!signal.aborted) setLoadFailed(true);
        },
      );
    return () => controller.abort();
  }, [available, getToken, attempt]);

  async function update(work: () => Promise<void>) {
    setBusy(true);
    setIssue('');
    setNotice('');
    try {
      await work();
    } catch {
      setIssue('Reminders could not be updated. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const turnOn = (publicKey: string) =>
    update(async () => {
      const subscription = await subscribeDevice(publicKey, accountId);
      if (!subscription) {
        setSupport(reminderSupport());
        return;
      }
      try {
        await requestAccountProcedure(getToken, 'enable', {
          minuteOfDay: minute,
          subscription,
        });
      } catch (error) {
        await unsubscribeDevice();
        throw error;
      }
      setDevice({ publicKey, enabled: true, minuteOfDay: minute });
    });
  const turnOff = (current: DeviceState) =>
    update(async () => {
      await removeDevice(getToken);
      setDevice({ ...current, enabled: false });
    });
  const saveTime = (current: DeviceState) =>
    update(async () => {
      await requestAccountProcedure(getToken, 'setTime', {
        minuteOfDay: minute,
      });
      setDevice({ ...current, minuteOfDay: minute });
      setNotice('Reminder time saved.');
    });

  function content(): ReactNode {
    if (support !== 'ready') return <p>{explanations[support]}</p>;
    if (!hasTimezone) return <p>Set your initial time zone on Home first.</p>;
    if (loadFailed)
      return (
        <>
          <p role="alert">Reminders could not load.</p>
          <Button
            variant="secondary"
            onClick={() => {
              setLoadFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </>
      );
    if (!device) return <p role="status">Loading reminders…</p>;
    const { publicKey } = device;
    if (!publicKey) return <p>Reminders aren&apos;t available right now.</p>;
    return (
      <>
        <label htmlFor="reminder-time">Reminder time</label>
        <select
          id="reminder-time"
          value={minute}
          disabled={busy}
          onChange={(event) => {
            setMinute(Number(event.target.value));
            setNotice('');
          }}
        >
          {times.map((value) => (
            <option key={value} value={value}>
              {formatReminderTime(value)}
            </option>
          ))}
        </select>
        {device.enabled ? (
          <>
            <p>
              Reminders are on for this device. They may arrive up to 15 minutes
              late.
            </p>
            <Button
              disabled={busy || minute === device.minuteOfDay}
              onClick={() => void saveTime(device)}
            >
              Save reminder time
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void turnOff(device)}
            >
              Turn off on this device
            </Button>
          </>
        ) : (
          <Button disabled={busy} onClick={() => void turnOn(publicKey)}>
            Turn on reminders
          </Button>
        )}
      </>
    );
  }

  return (
    <section className="reminder-settings" aria-labelledby="reminder-title">
      <h3 id="reminder-title">Daily reminder</h3>
      <p>
        Get one reminder a day if your lesson or Sunday review isn&apos;t
        finished.
      </p>
      {content()}
      {issue && <p role="alert">{issue}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
