import { useEffect, useState } from 'react';
import { requestAccountProcedure } from './api';
import { Button, Card } from './design/primitives';
import {
  currentEndpoint,
  declineOffer,
  formatReminderTime,
  offerDeclined,
  reminderSupport,
  type DeviceState,
} from './reminders';
import { stillOff, turningOn, turnOnReminders } from './turn-on-reminders';

/** Asks once per device. Phones show their own prompt only after this tap. */
export function ReminderOffer({
  getToken,
  accountId,
}: {
  getToken: () => Promise<string | null>;
  accountId: string;
}) {
  const [hidden, setHidden] = useState(
    () => reminderSupport() !== 'ready' || offerDeclined(accountId),
  );
  const [device, setDevice] = useState<DeviceState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (hidden) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const endpoint = await currentEndpoint();
      if (endpoint || signal.aborted) return;
      const next = await requestAccountProcedure<DeviceState>(
        getToken,
        'getDevice',
        { endpoint },
        signal,
      );
      if (!signal.aborted) setDevice(next);
    }
    // Home works without the offer, so a failed lookup shows nothing.
    void load().catch(() => {});
    return () => controller.abort();
  }, [hidden, getToken]);

  if (hidden || !device?.publicKey) return null;
  const { enabled, minuteOfDay, publicKey } = device;

  async function accept(key: string) {
    setBusy(true);
    setFailed(false);
    setDismissed(false);
    try {
      if (await turnOnReminders(getToken, accountId, key, minuteOfDay))
        setDevice({ publicKey: key, minuteOfDay, enabled: true });
      else if (reminderSupport() === 'ready') setDismissed(true);
      else setHidden(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card headingId="reminder-offer" className="reminder-offer">
      <h2 id="reminder-offer">Daily reminder</h2>
      {enabled ? (
        <p role="status">
          Reminders are on. You can change the time in Settings.
        </p>
      ) : (
        <>
          <p>
            {`Get a reminder at ${formatReminderTime(minuteOfDay)} if your daily lesson isn't finished?`}
          </p>
          <div className="reminder-offer-actions">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void accept(publicKey)}
            >
              Turn on reminders
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                declineOffer(accountId);
                setHidden(true);
              }}
            >
              Not now
            </Button>
          </div>
        </>
      )}
      {busy && <p role="status">{turningOn}</p>}
      {dismissed && <p role="status">{stillOff}</p>}
      {failed && <p role="alert">Reminders could not be updated. Try again.</p>}
    </Card>
  );
}
