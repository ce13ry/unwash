import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { getFixtureCase } from './fixtures';
import { TeachingCardFixture } from './TeachingCardFixture';
import './fixture.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing fixture root.');

createRoot(root).render(
  <StrictMode>
    <TeachingCardFixture fixtureCase={getFixtureCase(window.location.search)} />
  </StrictMode>,
);
