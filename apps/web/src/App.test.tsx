import type { ReactNode } from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { releaseOtherLearner, removeDevice } from './reminders';

const { signOut, useAuth } = vi.hoisted(() => ({
  signOut: vi.fn(),
  useAuth: vi.fn(),
}));
vi.mock('./reminders', async (original) => ({
  ...(await original<object>()),
  releaseOtherLearner: vi.fn(async () => {}),
  removeDevice: vi.fn(async () => {}),
}));
vi.mock('@clerk/react', () => ({
  ClerkProvider: ({ children }: { children: ReactNode }) => children,
  ClerkLoaded: ({ children }: { children: ReactNode }) => children,
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  SignIn: () => <button>Sign in with Clerk</button>,
  useAuth,
  useClerk: () => ({ signOut }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('shows sign-in on a direct protected URL without requesting account data', () => {
  window.history.replaceState(null, '', '/onboarding/pronunciation');
  useAuth.mockReturnValue({ isLoaded: true, isSignedIn: false });
  const fetch = vi.spyOn(globalThis, 'fetch');
  render(<App />);
  expect(
    screen.getByRole('button', { name: 'Sign in with Clerk' }),
  ).toBeInTheDocument();
  expect(
    screen.queryByText('Choose how pronunciation is shown'),
  ).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
});

it('hides saved choices when the server rejects the session', async () => {
  const getToken = async () => 'fixture';
  useAuth.mockReturnValue({
    isLoaded: true,
    isSignedIn: true,
    sessionId: 'test',
    userId: 'user',
    getToken,
  });
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 401 }),
  );
  render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Your session ended',
  );
  expect(
    screen.queryByText('Choose how pronunciation is shown'),
  ).not.toBeInTheDocument();
});

it.each([
  ['after it succeeds', async () => {}],
  [
    'even if it fails',
    async () => {
      throw new Error('offline');
    },
  ],
])('stops reminders before signing out, %s', async (_case, remove) => {
  const getToken = async () => 'fixture';
  useAuth.mockReturnValue({
    isLoaded: true,
    isSignedIn: true,
    sessionId: 'test',
    userId: 'user',
    getToken,
  });
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(null, { status: 500 }),
  );
  signOut.mockClear();
  vi.mocked(removeDevice).mockImplementation(async () => {
    expect(signOut).not.toHaveBeenCalled();
    await remove();
  });
  render(<App />);
  expect(releaseOtherLearner).toHaveBeenCalledWith('user');
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  expect(removeDevice).toHaveBeenCalledWith(getToken);
});
