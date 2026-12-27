import { afterEach, expect, it, vi } from 'vitest';
import {
  installOption,
  isAppleTouchDevice,
  promptInstall,
  watchInstallPrompt,
} from './install';

function displayMode(mode: 'browser' | 'standalone') {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes(mode),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function offerInstall(outcome: 'accepted' | 'dismissed' = 'dismissed') {
  const prompt = vi.fn(async () => ({ outcome }));
  const event = Object.assign(
    new Event('beforeinstallprompt', { cancelable: true }),
    { prompt },
  );
  window.dispatchEvent(event);
  return { event, prompt };
}

watchInstallPrompt();

afterEach(() => {
  window.dispatchEvent(new Event('appinstalled'));
  vi.unstubAllGlobals();
});

it('offers the browser prompt once and leaves nothing after it is used', async () => {
  displayMode('browser');
  expect(installOption()).toBeNull();
  const { event, prompt } = offerInstall();
  expect(event.defaultPrevented).toBe(true);
  expect(installOption()).toBe('prompt');
  await promptInstall();
  await promptInstall();
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(installOption()).toBeNull();
});

it('drops the offer after installation and inside the installed app', () => {
  displayMode('browser');
  offerInstall();
  window.dispatchEvent(new Event('appinstalled'));
  expect(installOption()).toBeNull();
  offerInstall();
  displayMode('standalone');
  expect(installOption()).toBeNull();
});

it('recognizes iPhone and iPad, including iPads that report a Mac', () => {
  const device = (userAgent: string, maxTouchPoints: number) =>
    isAppleTouchDevice({ userAgent, maxTouchPoints });
  expect(device('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)', 5)).toBe(true);
  expect(device('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 5)).toBe(true);
  expect(device('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 0)).toBe(false);
  expect(device('Mozilla/5.0 (Linux; Android 16)', 5)).toBe(false);
});
