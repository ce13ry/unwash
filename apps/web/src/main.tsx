import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { shouldLoadS01PreviewHarness } from './entry';

const root = document.getElementById('root');

if (!root) throw new Error('Missing application root.');

const reactRoot = createRoot(root);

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
