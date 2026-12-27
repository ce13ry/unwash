import { useSyncExternalStore } from 'react';
import { Button } from './design/primitives';
import {
  installOption,
  promptInstall,
  subscribeToInstallOption,
} from './install';

export function InstallHelp() {
  const option = useSyncExternalStore(subscribeToInstallOption, installOption);
  if (!option) return null;
  return (
    <section className="install-help" aria-labelledby="install-title">
      <h3 id="install-title">Install the app</h3>
      {option === 'prompt' ? (
        <>
          <p>Open Unwash from its own icon.</p>
          <Button
            variant="secondary"
            onClick={() => void promptInstall().catch(() => {})}
          >
            Install Unwash
          </Button>
        </>
      ) : (
        <p>
          Tap Share in your browser, then Add to Home Screen. You may need to
          sign in again the first time you open it.
        </p>
      )}
    </section>
  );
}
