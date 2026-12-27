import '@fontsource/noto-serif-sc/600.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installClientErrorReporting } from './client-errors';
import { shouldLoadS01PreviewHarness } from './entry';
import { watchInstallPrompt } from './install';

const root = document.getElementById('root');

if (!root) throw new Error('Missing application root.');

watchInstallPrompt();

const errorHandlers =
  import.meta.env.VITE_OBSERVABILITY_ENABLED === '1'
    ? installClientErrorReporting()
    : undefined;
const reactRoot = createRoot(root, errorHandlers);

if (
  shouldLoadS01PreviewHarness(
    import.meta.env.VITE_APP_ENV,
    window.location.pathname,
  )
) {
  void import('./preview/PreviewAuthHarness').then(({ PreviewAuthHarness }) => {
    reactRoot.render(
      <StrictMode>
        <PreviewAuthHarness />
      </StrictMode>,
    );
  });
} else {
  reactRoot.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
