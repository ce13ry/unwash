import { sendNotification } from 'web-push';

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushSender = (
  target: PushTarget,
  body: string,
) => Promise<'sent' | 'gone' | 'failed'>;

export function createPushSender(keys: {
  publicKey: string;
  privateKey: string;
}): PushSender {
  return async ({ endpoint, p256dh, auth }, body) => {
    try {
      await sendNotification(
        { endpoint, keys: { p256dh, auth } },
        JSON.stringify({ body }),
        {
          // A phone that is off for longer misses this reminder.
          TTL: 7200,
          timeout: 5000,
          topic: 'daily-reminder',
          vapidDetails: { subject: 'https://unwash.vercel.app', ...keys },
        },
      );
      return 'sent';
    } catch (error) {
      // Never log this error. It contains the device's push address.
      const { statusCode } = error as { statusCode?: number };
      return statusCode === 404 || statusCode === 410 ? 'gone' : 'failed';
    }
  };
}
