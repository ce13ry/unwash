import process from 'node:process';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser',
  testMatch: 's04.e2e.mjs',
  globalSetup: './browser/start-s03-fixture.mjs',
  use: {
    baseURL: 'http://127.0.0.1:5180',
    browserName: 'chromium',
    channel: process.env.S04_BROWSER_CHANNEL,
  },
});
