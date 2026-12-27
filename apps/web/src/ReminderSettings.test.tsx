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
import { ReminderSettings } from './ReminderSettings';

vi.mock('./api', () => ({ requestAccountProcedure: vi.fn() }));
vi.mock('./reminders', async (original) => ({
  ...(await original<typeof reminders>()),
  reminderSupport: vi.fn(),
  currentEndpoint: vi.fn(),
  subscribeDevice: vi.fn(),
  unsubscribeDevice: vi.fn(),
  removeDevice: vi.fn(),
}));

const request = vi.mocked(requestAccountProcedure);
const support = vi.mocked(reminders.reminderSupport);
const subscribe = vi.mocked(reminders.subscribeDevice);
const getToken = async () => 'token';
const subscription = {
  endpoint: 'https://web.push.apple.com/a',
  keys: { p256dh: 'p', auth: 'a' },
};
let device: reminders.DeviceState;

beforeEach(() => {
  device = { minuteOfDay: 1020, enabled: false, publicKey: 'key' };
  support.mockReturnValue('ready');
  vi.mocked(reminders.currentEndpoint).mockResolvedValue(null);
  subscribe.mockResolvedValue(subscription);
  request.mockImplementation(async (_token, procedure) =>
    procedure === 'getDevice' ? device : undefined,
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const show = (hasTimezone = true) =>
  render(
    <ReminderSettings
      getToken={getToken}
      accountId="learner"
      hasTimezone={hasTimezone}
    />,
  );
const button = (name: string) => screen.findByRole('button', { name });

it.each([
  ['install', /add Unwash to your Home Screen/],
  ['blocked', /Notifications are blocked for Unwash/],
  ['unsupported', /aren't available on this device/],
] as const)('explains the %s state without a request', (state, text) => {
  support.mockReturnValue(state);
  show();
  expect(screen.getByText(text)).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});

it('needs a time zone and a configured server', async () => {
  const { unmount } = show(false);
  expect(screen.getByText(/Set your initial time zone/)).toBeInTheDocument();
  unmount();
  device.publicKey = null;
  show();
  expect(
    await screen.findByText(/aren't available right now/),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('offers every 15 minutes up to 11:15 PM, starting at 5 PM', async () => {
  show();
  const time = await screen.findByLabelText<HTMLSelectElement>('Reminder time');
  expect(time.options).toHaveLength(94);
  expect(time.selectedOptions[0]).toHaveTextContent('5:00 PM');
  expect(time.options[93]).toHaveTextContent('11:15 PM');
});

it('turns on at the chosen time, changes it, and turns off', async () => {
  show();
  fireEvent.change(await screen.findByLabelText('Reminder time'), {
    target: { value: '1140' },
  });
  fireEvent.click(await button('Turn on reminders'));
  expect(
    await screen.findByText(/Reminders are on for this device/),
  ).toBeInTheDocument();
  expect(subscribe).toHaveBeenCalledWith('key', 'learner');
  expect(request).toHaveBeenCalledWith(getToken, 'enable', {
    minuteOfDay: 1140,
    subscription,
  });

  expect(await button('Save reminder time')).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Reminder time'), {
    target: { value: '1200' },
  });
  fireEvent.click(await button('Save reminder time'));
  expect(await screen.findByText('Reminder time saved.')).toBeInTheDocument();
  expect(request).toHaveBeenCalledWith(getToken, 'setTime', {
    minuteOfDay: 1200,
  });

  fireEvent.click(await button('Turn off on this device'));
  expect(await button('Turn on reminders')).toBeEnabled();
  expect(reminders.removeDevice).toHaveBeenCalledWith(getToken);
  // Home must not offer them again.
  expect(reminders.offerDeclined('learner')).toBe(true);
  expect(reminders.offerDeclined('someone-else')).toBe(false);
});

it('stays off when the permission prompt is closed', async () => {
  subscribe.mockResolvedValue(null);
  show();
  fireEvent.click(await button('Turn on reminders'));
  await waitFor(() => expect(subscribe).toHaveBeenCalled());
  expect(await button('Turn on reminders')).toBeEnabled();
  expect(request).not.toHaveBeenCalledWith(
    getToken,
    'enable',
    expect.anything(),
  );
});

it('shows progress, then explains a closed permission prompt', async () => {
  let finish!: (value: null) => void;
  subscribe.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  show();
  fireEvent.click(await button('Turn on reminders'));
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

it('explains how to recover when permission is refused', async () => {
  subscribe.mockImplementation(async () => {
    support.mockReturnValue('blocked');
    return null;
  });
  show();
  fireEvent.click(await button('Turn on reminders'));
  expect(
    await screen.findByText(/Notifications are blocked for Unwash/),
  ).toBeInTheDocument();
});

it('undoes the subscription when saving fails', async () => {
  request.mockImplementation(async (_token, procedure) => {
    if (procedure === 'getDevice') return device;
    throw new Error('offline');
  });
  show();
  fireEvent.click(await button('Turn on reminders'));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Reminders could not be updated. Try again.',
  );
  expect(reminders.unsubscribeDevice).toHaveBeenCalled();
  expect(await button('Turn on reminders')).toBeEnabled();
});

it('can retry loading', async () => {
  request.mockRejectedValueOnce(new Error('offline'));
  show();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Reminders could not load.',
  );
  fireEvent.click(await button('Try again'));
  expect(await button('Turn on reminders')).toBeEnabled();
});
