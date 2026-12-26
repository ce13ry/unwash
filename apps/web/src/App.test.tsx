import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock('@clerk/react', () => ({
  ClerkProvider: ({ children }: { children: ReactNode }) => children,
  ClerkLoaded: ({ children }: { children: ReactNode }) => children,
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  SignIn: () => <button>Sign in with Clerk</button>,
  useAuth,
  useClerk: () => ({ signOut: vi.fn() }),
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
