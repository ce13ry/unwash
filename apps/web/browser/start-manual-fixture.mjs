import { fork } from 'node:child_process';
import console from 'node:console';
import { once } from 'node:events';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import startFixture from './start-p1-fixture.mjs';

const webPort = Number(process.env.UNWASH_SCENARIO_PORT ?? '5197');
if (!Number.isInteger(webPort) || webPort < 1024 || webPort > 65535)
  throw new Error(
    'UNWASH_SCENARIO_PORT must be a port between 1024 and 65535.',
  );
const origin = 'http://127.0.0.1:' + webPort;
const apiDirectory = fileURLToPath(new URL('../../api/', import.meta.url));
const apiScript = fileURLToPath(
  new URL('../../api/test/start-teaching-browser.ts', import.meta.url),
);
// The stored release loads by default. Source paths build a fresh one instead.
const hskRelease = process.env.UNWASH_HSK_RELEASE ?? '1';
const fixture = fork(apiScript, [], {
  cwd: apiDirectory,
  execArgv: ['--import', 'tsx'],
  env: {
    ...process.env,
    TEST_DATABASE_URL:
      process.env.TEST_DATABASE_URL ??
      'postgresql://postgres:postgres@127.0.0.1:54329/unwash',
    P3_BROWSER_API_PORT: '0',
    UNWASH_MANUAL_FIXTURE_ORIGIN: origin,
    UNWASH_READING_GOALS_PREVIEW: '1',
    UNWASH_HSK_RELEASE: hskRelease,
    // Listening decisions outlive the disposable database.
    UNWASH_HSK_AUDIO_REVIEWS:
      process.env.UNWASH_HSK_AUDIO_REVIEWS ??
      fileURLToPath(
        new URL(
          '../../../curriculum/media/pronunciation/reviews.json',
          import.meta.url,
        ),
      ),
  },
});

let closeWeb;
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  if (fixture.connected) fixture.send('stop', () => undefined);
  await closeWeb?.();
}

process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
try {
  const ready = await Promise.race([
    once(fixture, 'message').then(([message]) =>
      message?.ready ? message.port : null,
    ),
    once(fixture, 'exit').then(() => null),
  ]);
  if (!stopping) {
    if (!ready)
      throw new Error(
        'The fixture API could not start. Check your disposable PostgreSQL service.',
      );
    closeWeb = await startFixture({
      projects: [{ use: { baseURL: origin } }],
      metadata: {
        fixtureApiPort: ready,
        manualScenarios: true,
        readingGoalsPreview: true,
        hskPreview:
          hskRelease === '1' || Boolean(process.env.UNWASH_HSK_INVENTORY),
      },
    });
    if (stopping) await closeWeb();
    else {
      console.log('Unwash test scenarios: ' + origin + '/scenarios');
      if (fixture.exitCode !== null || fixture.signalCode !== null)
        await stop();
      else fixture.once('exit', () => void stop());
    }
  }
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : 'Unable to start the fixture preview.',
  );
  process.exitCode = 1;
  await stop();
}
