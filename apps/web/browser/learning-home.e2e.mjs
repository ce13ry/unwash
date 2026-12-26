import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fileURLToPath, URL } from 'node:url';

const profile = {
  track: 'mandarin-simplified',
  pronunciation: 'pinyin',
  start: 'HSK 1',
  target: 'HSK 2',
  pace: 5,
};
const day = {
  profile,
  timezone: 'America/Los_Angeles',
  localDate: '2026-03-07',
  serverNow: '2026-03-08T07:00:00Z',
  nextUnlock: '2026-03-08T08:00:00Z',
  progress: {
    learned: 2,
    target: 20,
    milestones: [{ id: 'transit', goal: 'Read transit signs', remaining: 4 }],
  },
  week: Array.from({ length: 7 }, (_, index) => ({
    weekday: index + 1,
    date: '2026-03-0' + (index + 2),
    current: index === 5,
    state: [
      'completed',
      'missed',
      'completed',
      'missed',
      'missed',
      'open',
      'review',
    ][index],
  })),
};
const lesson = {
  action: 'lesson',
  warmup: [],
  track: 'mandarin-simplified',
  pronunciation: 'pinyin',
  lesson: {
    id: 'fixture-lesson',
    localDate: day.localDate,
    completed: false,
    section: 'warmup',
    revision: null,
  },
  items: ['one', 'two', 'three', 'four', 'five'].map((characterId, index) => ({
    characterId,
    position: index + 1,
  })),
};
const result = (route, data) => route.fulfill({ json: { result: { data } } });
const uuidv7 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

test.use({ timezoneId: 'America/Los_Angeles' });

test('saves detection, retries a lost lesson response after refresh, and resumes in a second tab', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  let timezone;
  let assigned = false;
  const starts = [];
  let timezoneWrites = 0;
  await context.route('**/api/trpc/*', async (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    switch (procedure) {
      case 'onboarding.getState':
        return result(route, { nextStep: 'home' });
      case 'home.getDashboard':
        expect(route.request().method()).toBe('GET');
        return result(
          route,
          timezone
            ? { ...day, action: assigned ? 'resume' : 'start' }
            : { profile, action: 'timezone_required' },
        );
      case 'home.setInitialTimezone': {
        const input = route.request().postDataJSON();
        expect(input.operationId).toMatch(uuidv7);
        timezone = input.timezone;
        timezoneWrites++;
        return result(route, { timezone });
      }
      case 'lesson.getToday': {
        expect(route.request().method()).toBe('POST');
        const input = route.request().postDataJSON();
        expect(input).toEqual({ operationId: expect.stringMatching(uuidv7) });
        starts.push(input.operationId);
        if (!assigned) {
          assigned = true;
          return route.abort();
        }
        return result(route, lesson);
      }
      default:
        throw new Error('Unexpected fixture procedure ' + procedure);
    }
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  const start = page.getByRole('button', { name: 'Start', exact: true });
  await expect(start).toBeVisible();
  expect(timezone).toBe('America/Los_Angeles');
  await expect(page.getByLabel('Time zone')).toHaveCount(0);
  await expect(page.getByText('2 / 20 characters learned')).toBeVisible();
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await start.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText(
    'The lesson could not open',
  );

  await page.reload();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(
    page.getByRole('heading', { name: 'Warmup', exact: true }),
  ).toBeFocused();
  await expect(page.getByText('5 new characters assigned for')).toBeVisible();
  expect(starts).toHaveLength(2);
  expect(starts[1]).toBe(starts[0]);

  const other = await context.newPage();
  await other.goto('/home');
  await other.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(other.getByText('5 new characters assigned for')).toBeVisible();
  expect(starts).toHaveLength(3);
  expect(starts[2]).not.toBe(starts[0]);
  expect(timezoneWrites).toBe(1);

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await expect(
    page.getByRole('button', { name: 'Resume Lesson' }),
  ).toBeVisible();
});

test('offers manual timezone selection when the server rejects detection', async ({
  page,
}) => {
  let timezone;
  let attempts = 0;
  await page.route('**/api/trpc/*', (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    if (procedure === 'onboarding.getState')
      return result(route, { nextStep: 'home' });
    if (procedure === 'home.getDashboard')
      return result(
        route,
        timezone
          ? { ...day, timezone, action: 'sunday' }
          : { profile, action: 'timezone_required' },
      );
    expect(procedure).toBe('home.setInitialTimezone');
    const input = route.request().postDataJSON();
    expect(input.operationId).toMatch(uuidv7);
    if (++attempts === 1) {
      expect(input.timezone).toBe('America/Los_Angeles');
      return route.fulfill({
        status: 400,
        json: { error: { data: { appCode: 'INVALID_REQUEST' } } },
      });
    }
    timezone = input.timezone;
    return result(route, { timezone });
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByLabel('Time zone').fill('America/Vancouver');
  await page.getByRole('button', { name: 'Save time zone' }).press('Enter');
  await expect(page.getByText('Sunday Review')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Start', exact: true }),
  ).toHaveCount(0);
  expect(timezone).toBe('America/Vancouver');
});

test('warns before exit or rewinding, resumes the saved section, and reconciles a stale tab', async ({
  page,
  context,
}) => {
  const session = { ...lesson, lesson: { ...lesson.lesson } };
  const moves = [];
  await context.route('**/api/trpc/*', (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    switch (procedure) {
      case 'onboarding.getState':
        return result(route, { nextStep: 'home' });
      case 'home.getDashboard':
        return result(route, { ...day, action: 'resume' });
      case 'lesson.getToday':
      case 'lesson.getSession':
        return result(route, session);
      case 'lesson.moveCheckpoint': {
        const command = route.request().postDataJSON();
        moves.push(command);
        if (command.revision !== session.lesson.revision) {
          return route.fulfill({
            status: 409,
            json: { error: { data: { appCode: 'CONFLICT' } } },
          });
        }
        session.lesson.section =
          command.action === 'back' ? command.section : 'learn';
        session.lesson.revision = command.operationId;
        return result(route, {
          section: session.lesson.section,
          revision: session.lesson.revision,
        });
      }
      default:
        throw new Error('Unexpected fixture procedure ' + procedure);
    }
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  const other = await context.newPage();
  await other.goto('/home');
  await other.getByRole('button', { name: 'Resume Lesson' }).click();
  await page.getByRole('button', { name: 'Continue to Learn' }).press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Learn', exact: true }),
  ).toBeFocused();
  await other.getByRole('button', { name: 'Continue to Learn' }).click();
  await expect(other.getByRole('status')).toContainText(
    'Lesson progress was refreshed',
  );
  await expect(
    other.getByRole('heading', { name: 'Learn', exact: true }),
  ).toBeVisible();

  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('lose progress beyond it');
    await dialog.dismiss();
  });
  await page.getByRole('button', { name: 'Warmup' }).press('Enter');
  expect(moves).toHaveLength(2);
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('Earlier sections are saved');
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await page.reload();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(
    page.getByRole('heading', { name: 'Learn', exact: true }),
  ).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Warmup' }).click();
  await expect(
    page.getByRole('heading', { name: 'Warmup', exact: true }),
  ).toBeFocused();
  expect(moves[2]).toMatchObject({
    action: 'back',
    section: 'warmup',
    confirmed: true,
  });
  await expect(page.getByText('5 new characters assigned for')).toBeVisible();
});

test('uses server time for the completed state and refreshes at the next unlock', async ({
  page,
}) => {
  let reads = 0;
  await page.clock.install({ time: new Date('2026-03-08T20:00:00Z') });
  await page.route('**/api/trpc/*', (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    if (procedure === 'onboarding.getState')
      return result(route, { nextStep: 'home' });
    expect(procedure).toBe('home.getDashboard');
    return result(
      route,
      ++reads === 1
        ? { ...day, action: 'completed', serverNow: '2026-03-08T07:59:50Z' }
        : { ...day, action: 'sunday' },
    );
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await expect(page.getByText(/Next lesson unlocks in 0h 0m/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Start', exact: true }),
  ).toHaveCount(0);
  await page.clock.fastForward(10_000);
  await expect(page.getByText('Sunday Review')).toBeVisible();
});

test('reveals each warmup card once, restarts after exit, and retries an explicit re-queue', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const audioKey = 'pronunciation/sha256/' + 'a'.repeat(64) + '.mp3';
  const session = {
    ...lesson,
    lesson: { ...lesson.lesson },
    warmup: [
      {
        characterId: 'train',
        glyph: '车',
        gloss: 'Vehicle',
        pinyin: 'chē',
        zhuyin: 'ㄔㄜ',
        audioKey,
        requeued: false,
      },
      {
        characterId: 'entry',
        glyph: '进',
        gloss: 'Enter',
        pinyin: 'jìn',
        zhuyin: 'ㄐㄧㄣˋ',
        audioKey: null,
        requeued: false,
      },
    ],
  };
  let audioRequests = 0;
  const attempts = [];
  const applied = new Set();
  await page.route(
    'https://unwash-audio.ubcguessr.com/' + audioKey,
    (route) => {
      audioRequests++;
      return route.fulfill({
        path: fileURLToPath(
          new URL(
            '../src/fixtures/s04/audio-comparison/shang.wav',
            import.meta.url,
          ),
        ),
        contentType: 'audio/wav',
      });
    },
  );
  await context.route('**/api/trpc/*', async (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    switch (procedure) {
      case 'onboarding.getState':
        return result(route, { nextStep: 'home' });
      case 'home.getDashboard':
        return result(route, { ...day, action: 'resume' });
      case 'lesson.getToday':
      case 'lesson.getSession':
        return result(route, session);
      case 'lesson.moveCheckpoint': {
        const command = route.request().postDataJSON();
        if (command.action === 'back') {
          session.lesson.section = 'warmup';
          session.lesson.revision = command.operationId;
          return result(route, {
            section: 'warmup',
            revision: command.operationId,
          });
        }
        attempts.push(command);
        for (const card of session.warmup) {
          if (command.requeue.includes(card.characterId)) {
            card.requeued = true;
            applied.add(card.characterId);
          }
        }
        session.lesson.section = 'learn';
        session.lesson.revision = command.operationId;
        if (attempts.length === 1) return route.abort();
        return result(route, {
          section: 'learn',
          revision: command.operationId,
        });
      }
      default:
        throw new Error('Unexpected fixture procedure ' + procedure);
    }
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(page.getByText('Character 1 of 2')).toBeVisible();
  await expect(page.getByText('Vehicle')).toHaveCount(0);
  expect(audioRequests).toBe(0);
  await page.getByRole('button', { name: 'Reveal' }).press('Enter');
  await expect(page.getByText('Vehicle')).toBeVisible();
  expect(audioRequests).toBe(0);
  await page.getByRole('button', { name: 'Play pronunciation' }).press('Enter');
  await expect.poll(() => audioRequests).toBe(1);
  const requeue = page.getByRole('button', { name: 'Send back to To-Learn' });
  await requeue.press('Enter');
  await expect(requeue).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Next character' }).press('Enter');
  await expect(page.getByText('Character 2 of 2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reveal' })).toBeFocused();
  await expect(page.getByText('车')).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(page.getByText('Character 1 of 2')).toBeVisible();
  await expect(page.getByText('Vehicle')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reveal' }).press('Enter');
  await expect(requeue).toHaveAttribute('aria-pressed', 'false');
  await requeue.press('Enter');
  await page.getByRole('button', { name: 'Next character' }).click();
  await page.getByRole('button', { name: 'Reveal' }).click();
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const finish = page.getByRole('button', { name: 'Continue to Learn' });
  await finish.press('Enter');
  await expect(page.getByRole('alert')).toContainText('could not be saved');
  await finish.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Learn', exact: true }),
  ).toBeFocused();
  expect(attempts).toEqual([attempts[0], attempts[0]]);
  expect(attempts[0].requeue).toEqual(['train']);
  expect([...applied]).toEqual(['train']);

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Warmup' }).click();
  await page.getByRole('button', { name: 'Reveal' }).click();
  await expect(page.getByText('Sent back to To-Learn.')).toBeVisible();
  await expect(requeue).toHaveCount(0);
});
