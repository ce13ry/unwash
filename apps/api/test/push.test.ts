import * as webPush from 'web-push';
import { afterEach, expect, it, vi } from 'vitest';
import { createPushSender } from '../src/push';

vi.mock('web-push', async (original) => ({
  ...(await original<typeof webPush>()),
  sendNotification: vi.fn(),
}));

const target = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/device',
  // A real browser-style P-256 public key and a 16-byte secret.
  p256dh: webPush.generateVAPIDKeys().publicKey,
  auth: Buffer.alloc(16, 7).toString('base64url'),
};
const keys = webPush.generateVAPIDKeys();
const message = {
  title: 'Daily lesson',
  body: "Don't forget your daily lesson.",
};
const send = vi.mocked(webPush.sendNotification);

afterEach(() => send.mockReset());

it('builds a valid, short-lived reminder request', async () => {
  send.mockImplementation(async (subscription, payload, options) => {
    // The library rejects malformed keys, contacts, topics and options here.
    const request = webPush.generateRequestDetails(
      subscription,
      payload as string,
      options,
    ) as webPush.RequestDetails;
    expect(request.endpoint).toBe(target.endpoint);
    expect(request.headers).toMatchObject({
      TTL: 7200,
      Topic: 'daily-reminder',
    });
    expect(payload).toBe(JSON.stringify(message));
    expect(options).toMatchObject({
      timeout: 5000,
      vapidDetails: { subject: 'https://unwash.vercel.app' },
    });
    return { statusCode: 201, body: '', headers: {} };
  });
  expect(await createPushSender(keys)(target, message)).toBe('sent');
  expect(send).toHaveBeenCalledTimes(1);
});

it.each([
  [404, 'gone'],
  [410, 'gone'],
  [429, 'failed'],
  [500, 'failed'],
  [undefined, 'failed'],
])('reports status %s as %s without logging', async (statusCode, result) => {
  const logs = [vi.spyOn(console, 'error'), vi.spyOn(console, 'info')];
  send.mockRejectedValue(Object.assign(new Error('push'), { statusCode }));
  expect(await createPushSender(keys)(target, message)).toBe(result);
  for (const log of logs) expect(log).not.toHaveBeenCalled();
});
