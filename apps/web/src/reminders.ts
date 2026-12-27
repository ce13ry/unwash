import { requestAccountProcedure } from './api';
import { isAppleTouchDevice } from './install';

export type DeviceState = {
  minuteOfDay: number;
  enabled: boolean;
  publicKey: string | null;
};
export type ReminderSupport = 'ready' | 'install' | 'blocked' | 'unsupported';
type GetToken = () => Promise<string | null>;

const ownerKey = 'unwash.reminder-owner';
const declinedKey = (userId: string) => 'unwash.reminder-declined.' + userId;
const serverWaitMs = 3000;

export function reminderSupport(): ReminderSupport {
  if (
    isAppleTouchDevice(navigator) &&
    !window.matchMedia('(display-mode: standalone)').matches
  )
    return 'install';
  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  )
    return 'unsupported';
  return Notification.permission === 'denied' ? 'blocked' : 'ready';
}

/** Stops Home from offering reminders to this learner on this device. */
export const declineOffer = (userId: string) =>
  localStorage.setItem(declinedKey(userId), '1');
export const offerDeclined = (userId: string) =>
  localStorage.getItem(declinedKey(userId)) !== null;

const timeFormat = new Intl.DateTimeFormat('en', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});
export const formatReminderTime = (minuteOfDay: number) =>
  timeFormat.format(minuteOfDay * 60_000).replace(/\s/u, ' ');

async function currentSubscription() {
  if (!('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

export async function currentEndpoint() {
  return (await currentSubscription())?.endpoint ?? null;
}

function usesKey(subscription: PushSubscription, publicKey: string) {
  const key = subscription.options.applicationServerKey;
  if (!key) return false;
  const encoded = btoa(String.fromCharCode(...new Uint8Array(key)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/u, '');
  return encoded === publicKey;
}

/** Call this directly from a tap. Returns null unless the learner allows it. */
export async function subscribeDevice(publicKey: string, userId: string) {
  // Phones ignore the request if other work comes between it and the tap.
  if ((await Notification.requestPermission()) !== 'granted') return null;
  await navigator.serviceWorker.register('/push-worker.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  let subscription = await pushManager.getSubscription();
  if (subscription && !usesKey(subscription, publicKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  localStorage.setItem(ownerKey, userId);
  const { p256dh = '', auth = '' } = subscription.toJSON().keys ?? {};
  return { endpoint: subscription.endpoint, keys: { p256dh, auth } };
}

/** Stops reminders on this device. The server drops the address on its next send. */
export async function unsubscribeDevice() {
  await (await currentSubscription())?.unsubscribe();
  localStorage.removeItem(ownerKey);
}

export async function removeDevice(getToken: GetToken) {
  const endpoint = await currentEndpoint();
  if (!endpoint) return;
  const forgotten = requestAccountProcedure(getToken, 'disable', {
    endpoint,
  }).catch(() => {});
  await unsubscribeDevice();
  // Being offline must not hold up signing out.
  await Promise.race([
    forgotten,
    new Promise((resolve) => setTimeout(resolve, serverWaitMs)),
  ]);
}

/** A session can expire without signing out, which leaves its reminders on. */
export async function releaseOtherLearner(userId: string) {
  const owner = localStorage.getItem(ownerKey);
  if (owner && owner !== userId) await unsubscribeDevice();
}
