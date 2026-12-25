import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ReviewPage } from './ReviewPage';

const root = document.getElementById('root');
if (!root) throw new Error('Missing review root.');

createRoot(root).render(
  <StrictMode>
    <ReviewPage />
  </StrictMode>,
);
