type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

const standalone = '(display-mode: standalone)';
const changed = 'unwash-install-change';
let offer: InstallPromptEvent | null = null;

function setOffer(next: InstallPromptEvent | null) {
  offer = next;
  window.dispatchEvent(new Event(changed));
}

/** Browsers offer installation once, often before Settings is open. */
export function watchInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Keeps the browser from showing its own banner during a lesson.
    event.preventDefault();
    setOffer(event as InstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => setOffer(null));
}

export function isAppleTouchDevice({
  userAgent,
  maxTouchPoints,
}: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>) {
  return (
    /iPhone|iPad|iPod/u.test(userAgent) ||
    // iPads report a Mac by default.
    (/Macintosh/u.test(userAgent) && maxTouchPoints > 1)
  );
}

/** Returns null when the app is installed or the browser cannot install it. */
export function installOption(): 'prompt' | 'share' | null {
  if (window.matchMedia(standalone).matches) return null;
  if (offer) return 'prompt';
  return isAppleTouchDevice(navigator) ? 'share' : null;
}

export function subscribeToInstallOption(notify: () => void) {
  const mode = window.matchMedia(standalone);
  window.addEventListener(changed, notify);
  mode.addEventListener('change', notify);
  return () => {
    window.removeEventListener(changed, notify);
    mode.removeEventListener('change', notify);
  };
}

export async function promptInstall() {
  const current = offer;
  // The browser accepts each offer only once.
  setOffer(null);
  await current?.prompt();
}
