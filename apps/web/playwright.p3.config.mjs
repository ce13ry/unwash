import { defineConfig } from '@playwright/test';
import accountFixture from './playwright.p1.config.mjs';

export default defineConfig({
  ...accountFixture,
  metadata: { fixtureApiPort: 8788 },
  testMatch: [
    'teaching.e2e.mjs',
    'lock-in.e2e.mjs',
    'context-reading.e2e.mjs',
    'milestone-achievement.e2e.mjs',
    'week-practice.e2e.mjs',
    'all-flashcards.e2e.mjs',
    'sunday-review.e2e.mjs',
    'history-settings.e2e.mjs',
  ],
  webServer: {
    command:
      'corepack pnpm --filter @unwash/api exec tsx test/start-teaching-browser.ts',
    url: 'http://127.0.0.1:8788/api/health',
    env: { P3_BROWSER_API_PORT: '8788' },
  },
});
