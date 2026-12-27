import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { requestAccountProcedure } from './api';
import * as reminders from './reminders';
import { ReminderOffer } from './ReminderOffer';

vi.mock('./api', () => ({ requestAccountProcedure: vi.fn() }));
vi.mock('./reminders', async (original) => ({
  ...(await original<typeof reminders>()),
  reminderSupport: vi.fn(),
  currentEndpoint: vi.fn(),
  subscribeDevice: vi.fn(),
  unsubscribeDevice: vi.fn(),
}));

const request = vi.mocked(requestAccountProcedure);
const support = vi.mocked(reminders.reminderSupport);
const subscribe = vi.mocked(reminders.subscribeDevice);
const endpoint = vi.mocked(reminders.currentEndpoint);
const getToken = async () => 'token';
const subscription = {
  endpoint: 'https://web.push.apple.com/a',
  keys: { p256dh: 'p', auth: 'a' },
};
let device: reminders.DeviceState;

beforeEach(() => {
  localStorage.clear();
  device = { minuteOfDay: 1020, enabled: false, publicKey: 'key' };
  support.mockReturnValue('ready');
  endpoint.mockResolvedValue(null);
  subscribe.mockResolvedValue(subscription);
  request.mockImplementation(async (_token, procedure) =>
    procedure === 'getDevice' ? device : undefined,
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const show = (accountId = 'learner') =>
  render(<ReminderOffer getToken={getToken} accountId={accountId} />);
const turnOn = () => screen.findByRole('button', { name: 'Turn on reminders' });
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

it('asks without requesting permission on its own', async () => {
  device.minuteOfDay = 1140;
  show();
  expect(
    await screen.findByText(
      "Get a reminder at 7:00 PM if your daily lesson isn't finished?",
    ),
  ).toBeInTheDocument();
  expect(subscribe).not.toHaveBeenCalled();
});

it("turns reminders on at the account's time", async () => {
  device.minuteOfDay = 1140;
  show();
  fireEvent.click(await turnOn());
  expect(
    await screen.findByText(
      'Reminders are on. You can change the time in Settings.',
    ),
  ).toBeInTheDocument();
  expect(screen.getAllByRole('status')).toHaveLength(1);
  expect(subscribe).toHaveBeenCalledWith('key', 'learner');
  expect(request).toHaveBeenCalledWith(getToken, 'enable', {
    minuteOfDay: 1140,
    subscription,
  });
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it.each(['install', 'blocked', 'unsupported'] as const)(
  'stays hidden without a request when reminders are %s',
  async (state) => {
    support.mockReturnValue(state);
    const { container } = show();
    await settle();
    expect(container).toBeEmptyDOMElement();
    expect(request).not.toHaveBeenCalled();
  },
);

it('stays hidden without a request when reminders are already on', async () => {
  endpoint.mockResolvedValue(subscription.endpoint);
  const { container } = show();
  await settle();
  expect(container).toBeEmptyDOMElement();
  expect(request).not.toHaveBeenCalled();
});

it.each([
  ['the server cannot send', async () => ({ ...device, publicKey: null })],
  [
    'the lookup fails',
    async () => {
      throw new Error('offline');
    },
  ],
])('stays hidden when %s', async (_case, respond) => {
  request.mockImplementation(respond);
  const { container } = show();
  await settle();
  expect(request).toHaveBeenCalled();
  expect(container).toBeEmptyDOMElement();
});

it('remembers Not now for this learner only', async () => {
  const { container, unmount } = show();
  fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
  expect(container).toBeEmptyDOMElement();
  unmount();
  request.mockClear();
  const again = show();
  await settle();
  expect(again.container).toBeEmptyDOMElement();
  expect(request).not.toHaveBeenCalled();
  again.unmount();
  show('someone-else');
  expect(await turnOn()).toBeInTheDocument();
});

it('keeps the offer when the permission prompt is closed', async () => {
  subscribe.mockResolvedValue(null);
  show();
  fireEvent.click(await turnOn());
  await waitFor(() => expect(subscribe).toHaveBeenCalled());
  await waitFor(async () => expect(await turnOn()).toBeEnabled());
});

it('shows progress, then explains a closed permission prompt', async () => {
  let finish!: (value: null) => void;
  subscribe.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  show();
  fireEvent.click(await turnOn());
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Turning on reminders. Choose Allow if your browser asks. This can take up to half a minute.',
  );
  finish(null);
  expect(
    await screen.findByText(
      'Reminders are still off. To turn them on, choose Allow when your browser asks.',
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Turning on reminders/)).not.toBeInTheDocument();
});

it('goes away when permission is refused', async () => {
  subscribe.mockImplementation(async () => {
    support.mockReturnValue('blocked');
    return null;
  });
  const { container } = show();
  fireEvent.click(await turnOn());
  await waitFor(() => expect(container).toBeEmptyDOMElement());
});

it('undoes the subscription and can be retried when saving fails', async () => {
  request.mockImplementation(async (_token, procedure) => {
    if (procedure === 'getDevice') return device;
    throw new Error('offline');
  });
  show();
  fireEvent.click(await turnOn());
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Reminders could not be updated. Try again.',
  );
  expect(reminders.unsubscribeDevice).toHaveBeenCalled();
  expect(await turnOn()).toBeEnabled();
});
