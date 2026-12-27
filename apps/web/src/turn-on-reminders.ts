import { requestAccountProcedure } from './api';
import { subscribeDevice, unsubscribeDevice } from './reminders';

// A browser's first subscription can take this long, and some browsers show
// their permission prompt only as a small icon.
export const turningOn =
  'Turning on reminders. Choose Allow if your browser asks. This can take up to half a minute.';
export const stillOff =
  'Reminders are still off. To turn them on, choose Allow when your browser asks.';

/** Call this directly from a tap. Returns false if the learner did not allow it. */
export async function turnOnReminders(
  getToken: () => Promise<string | null>,
  accountId: string,
  publicKey: string,
  minuteOfDay: number,
) {
  const subscription = await subscribeDevice(publicKey, accountId);
  if (!subscription) return false;
  try {
    await requestAccountProcedure(getToken, 'enable', {
      minuteOfDay,
      subscription,
    });
  } catch (error) {
    await unsubscribeDevice();
    throw error;
  }
  return true;
}
