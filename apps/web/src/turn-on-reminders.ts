import { requestAccountProcedure } from './api';
import { subscribeDevice, unsubscribeDevice } from './reminders';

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
