import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { defineConfig } from '@playwright/test';
import accountFixture from './playwright.p1.config.mjs';

const baseURL = process.env.P3_BROWSER_WEB_PORT
  ? `http://127.0.0.1:${Number(process.env.P3_BROWSER_WEB_PORT)}`
  : accountFixture.use.baseURL;
const apiPort = Number(process.env.P3_BROWSER_API_PORT ?? '8788');
const readingGoalsPreview = process.env.UNWASH_READING_GOALS_PREVIEW === '1';
const hskSources = Boolean(process.env.UNWASH_HSK_INVENTORY);
const hskPreview =
  readingGoalsPreview && (hskSources || process.env.UNWASH_HSK_RELEASE === '1');

export default defineConfig({
  ...accountFixture,
  use: { ...accountFixture.use, baseURL },
  metadata: {
    fixtureApiPort: apiPort,
    manualScenarios: true,
    readingGoalsPreview,
    hskPreview,
  },
  testMatch: [
    'teaching.e2e.mjs',
    'lock-in.e2e.mjs',
    'context-reading.e2e.mjs',
    'milestone-achievement.e2e.mjs',
    'week-practice.e2e.mjs',
    'all-flashcards.e2e.mjs',
    'sunday-review.e2e.mjs',
    'history-settings.e2e.mjs',
    'account-data.e2e.mjs',
    'full-story.e2e.mjs',
    'manual-scenarios.e2e.mjs',
    ...(hskPreview
      ? ['hsk-preview.e2e.mjs', ...(hskSources ? ['listening.e2e.mjs'] : [])]
      : readingGoalsPreview
        ? ['reading-goals.e2e.mjs']
        : []),
  ],
  webServer: {
    command:
      'corepack pnpm --filter @unwash/api exec tsx test/start-teaching-browser.ts',
    url: `http://127.0.0.1:${apiPort}/api/health`,
    env: {
      P3_BROWSER_API_PORT: String(apiPort),
      UNWASH_MANUAL_FIXTURE_ORIGIN: baseURL,
      UNWASH_HSK_AUDIO_REVIEWS: join(
        tmpdir(),
        `unwash-listening-${apiPort}-${Date.now()}.json`,
      ),
    },
  },
});
