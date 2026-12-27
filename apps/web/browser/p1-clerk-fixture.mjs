import { createElement, useSyncExternalStore } from 'react';

const browser = globalThis.window;
const storageKey = 'p1-fixture-session';
const read = () => browser.localStorage.getItem(storageKey);
const listen = (notify) => {
  browser.addEventListener('storage', notify);
  return () => browser.removeEventListener('storage', notify);
};
const getToken = async () => read();
export const setSession = (value) => {
  if (value) browser.localStorage.setItem(storageKey, value);
  else browser.localStorage.removeItem(storageKey);
  browser.dispatchEvent(new browser.Event('storage'));
};

export const ClerkProvider = ({ children }) => children;
export const ClerkLoaded = ({ children }) => children;
export const ClerkLoading = () => null;
export const ClerkFailed = () => null;
export const SignIn = () =>
  createElement(
    'button',
    { onClick: () => setSession('fixture') },
    'Sign in fixture',
  );
export const useClerk = () => ({ signOut: async () => setSession(null) });
export function useAuth() {
  const sessionId = useSyncExternalStore(listen, read);
  return {
    isLoaded: true,
    isSignedIn: Boolean(sessionId),
    sessionId,
    userId: sessionId,
    getToken,
  };
}
