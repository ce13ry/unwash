import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  currentEndpoint,
  formatReminderTime,
  releaseOtherLearner,
  reminderSupport,
  removeDevice,
  subscribeDevice,
} from './reminders';

const endpoint = 'https://web.push.apple.com/device';
const publicKey = 'AQID'; // Bytes 1, 2, 3.
const keys = { p256dh: 'public', auth: 'secret' };
const events: string[] = [];
let current: ReturnType<typeof makeSubscription> | null;

function makeSubscription(bytes = [1, 2, 3], address = endpoint) {
  return {
    endpoint: address,
    options: { applicationServerKey: new Uint8Array(bytes).buffer },
    toJSON: () => ({ endpoint: address, expirationTime: null, keys }),
    unsubscribe: vi.fn(async () => {
      events.push('unsubscribe');
      current = null;
      return true;
    }),
  };
}

const requestPermission = vi.fn<() => Promise<NotificationPermission>>();
const pushManager = {
  getSubscription: vi.fn(async () => current),
  subscribe: vi.fn(async (options: object) => {
    events.push('subscribe');
    expect(options).toEqual({
      userVisibleOnly: true,
      applicationServerKey: publicKey,
    });
    return (current = makeSubscription());
  }),
};

function stubBrowser(permission: NotificationPermission = 'default') {
  vi.stubGlobal('Notification', { permission, requestPermission });
  vi.stubGlobal('PushManager', class {});
  const registration = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      ready: Promise.resolve(registration),
      getRegistration: async () => registration,
      register: async (path: string) => {
        events.push('register ' + path);
        return registration;
      },
    },
  });
}

function stubDevice(userAgent: string, standalone = false) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  vi.stubGlobal('matchMedia', () => ({ matches: standalone }));
}
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)';
const android = 'Mozilla/5.0 (Linux; Android 16) Chrome/159.0.0.0 Mobile';

beforeEach(() => {
  current = null;
  events.length = 0;
  localStorage.clear();
  requestPermission.mockReset().mockImplementation(async () => {
    events.push('ask');
    return 'granted';
  });
  stubDevice(android);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

it('reports what this browser can do', () => {
  expect(reminderSupport()).toBe('unsupported');
  stubBrowser();
  expect(reminderSupport()).toBe('ready');
  stubBrowser('denied');
  expect(reminderSupport()).toBe('blocked');
});

it('asks iPhone browsers to install first', () => {
  stubDevice(iphone);
  expect(reminderSupport()).toBe('install');
  stubDevice(iphone, true);
  stubBrowser();
  expect(reminderSupport()).toBe('ready');
});

it('asks for permission before anything else, then subscribes', async () => {
  stubBrowser();
  // Strict comparison: the server rejects extra fields.
  expect(await subscribeDevice(publicKey, 'learner')).toStrictEqual({
    endpoint,
    keys,
  });
  expect(events).toEqual(['ask', 'register /push-worker.js', 'subscribe']);
  expect(await currentEndpoint()).toBe(endpoint);
});

it.each(['default', 'denied'] as const)(
  'creates nothing when permission is %s',
  async (permission) => {
    stubBrowser();
    requestPermission.mockResolvedValue(permission);
    expect(await subscribeDevice(publicKey, 'learner')).toBeNull();
    expect(events).toEqual([]);
  },
);

it('replaces a subscription made with an old server key', async () => {
  stubBrowser('granted');
  current = makeSubscription([9, 9, 9], 'https://web.push.apple.com/old');
  expect(await subscribeDevice(publicKey, 'learner')).toMatchObject({
    endpoint,
  });
  expect(events.slice(-2)).toEqual(['unsubscribe', 'subscribe']);
});

it('keeps a subscription that already uses the server key', async () => {
  stubBrowser('granted');
  current = makeSubscription();
  await subscribeDevice(publicKey, 'learner');
  expect(events).not.toContain('subscribe');
});

it("stops another learner's reminders on a shared device", async () => {
  stubBrowser('granted');
  await subscribeDevice(publicKey, 'first');
  await releaseOtherLearner('first');
  expect(current).not.toBeNull();
  await releaseOtherLearner('second');
  expect(current).toBeNull();
});

it('unsubscribes here even when the server cannot be reached', async () => {
  stubBrowser('granted');
  current = makeSubscription();
  const fetch = vi
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('offline'));
  await removeDevice(async () => 'token');
  expect(current).toBeNull();
  expect(JSON.parse(String(fetch.mock.calls[0]![1]!.body))).toEqual({
    endpoint,
  });
  expect(String(fetch.mock.calls[0]![0])).toBe('/api/trpc/reminders.disable');
});

it('gives up on a hanging server after 3 seconds', async () => {
  vi.useFakeTimers();
  stubBrowser('granted');
  current = makeSubscription();
  let done = false;
  void removeDevice(() => new Promise(() => {})).then(() => (done = true));
  await vi.advanceTimersByTimeAsync(2900);
  expect(done).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  expect(done).toBe(true);
  expect(current).toBeNull();
});

it('does nothing on a device without reminders', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  await removeDevice(async () => 'token');
  await releaseOtherLearner('learner');
  expect(await currentEndpoint()).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it('formats reminder times', () => {
  expect([0, 720, 1020, 1395].map(formatReminderTime)).toEqual([
    '12:00 AM',
    '12:00 PM',
    '5:00 PM',
    '11:15 PM',
  ]);
});
