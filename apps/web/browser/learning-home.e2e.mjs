import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { acceptDialog, cancelDialog } from './confirm-dialog.mjs';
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
    levels: [
      { label: 'HSK 1', learned: 2, target: 12 },
      { label: 'HSK 2', learned: 0, target: 8 },
    ],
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
      'open',
    ][index],
  })),
};
const lesson = {
  action: 'lesson',
  warmup: [],
  teaching: [],
  review: [],
  reading: [],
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

test.beforeEach(async ({ context }) => {
  // These fixtures do not use the reminder API.
  await context.addInitScript(() => {
    if (globalThis.Notification)
      Object.defineProperty(globalThis.Notification, 'permission', {
        value: 'denied',
      });
  });
});

for (const width of [320, 1024]) {
  test(`Home skeleton keeps the dashboard layout at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 780 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let showAccount;
    const accountReady = new Promise((resolve) => {
      showAccount = resolve;
    });
    let showDashboard;
    const dashboardReady = new Promise((resolve) => {
      showDashboard = resolve;
    });
    await page.route('**/api/trpc/*', async (route) => {
      const procedure = new URL(route.request().url()).pathname
        .split('/')
        .at(-1);
      if (procedure === 'onboarding.getState') {
        await accountReady;
        return result(route, { nextStep: 'home' });
      }
      expect(procedure).toBe('home.getDashboard');
      await dashboardReady;
      return result(route, { ...day, action: 'start' });
    });

    await page.goto('/home');
    await page.getByRole('button', { name: 'Sign in fixture' }).click();
    const loading = page.getByRole('status', { name: 'Loading Unwash' });
    await expect(loading).toBeVisible();
    await expect(loading).toHaveText('');
    await expect(loading.getByRole('button')).toHaveCount(0);

    const sections = page.locator(
      '.home-dashboard > :is(.design-card, .home-feature-links)',
    );
    const bounds = () =>
      sections.evaluateAll((elements) =>
        elements.map((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        }),
      );
    const loadingBounds = await bounds();
    await expect(page.locator('.account-brand')).toBeHidden();
    const dashboardRequest = page.waitForRequest(
      '**/api/trpc/home.getDashboard*',
    );
    showAccount();
    await dashboardRequest;
    await expect(loading).toBeVisible();
    expect(await bounds()).toEqual(loadingBounds);
    await page.screenshot({ path: test.info().outputPath('loading.png') });

    showDashboard();
    await expect(
      page.getByRole('button', { name: 'Start', exact: true }),
    ).toBeVisible();
    await expect(loading).toHaveCount(0);
    await expect(page.locator('.account-brand')).toBeVisible();
    await page.screenshot({ path: test.info().outputPath('home.png') });
    const loadedBounds = await bounds();
    expect(loadedBounds).toHaveLength(4);
    expect(loadingBounds).toHaveLength(loadedBounds.length);
    for (const [index, loaded] of loadedBounds.entries()) {
      expect(loadingBounds[index].x).toBe(loaded.x);
      expect(loadingBounds[index].width).toBe(loaded.width);
      expect(Math.abs(loadingBounds[index].y - loaded.y)).toBeLessThanOrEqual(
        4,
      );
      expect(
        Math.abs(loadingBounds[index].height - loaded.height),
      ).toBeLessThanOrEqual(4);
    }
  });
}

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
  await expect(
    page.getByRole('heading', { name: 'Warmup', exact: true }),
  ).toBeVisible();
  // With nothing to review, the button sits at the bottom of the phone screen.
  await expect(page.getByText('No characters to review yet.')).toBeVisible();
  const box = await page
    .getByRole('button', { name: 'Continue to Learn' })
    .boundingBox();
  expect(box.y + box.height).toBeGreaterThan(740);
  expect(box.y + box.height).toBeLessThanOrEqual(780);
  await page.screenshot({ path: test.info().outputPath('empty-warmup.png') });
  expect(starts).toHaveLength(2);
  expect(starts[1]).toBe(starts[0]);

  const other = await context.newPage();
  await other.goto('/home');
  await other.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(
    other.getByRole('heading', { name: 'Warmup', exact: true }),
  ).toBeVisible();
  expect(starts).toHaveLength(3);
  expect(starts[2]).not.toBe(starts[0]);
  expect(timezoneWrites).toBe(1);

  await page.getByRole('button', { name: 'Back to Home' }).click();
  await acceptDialog(page);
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
          ? { ...day, timezone, action: 'start' }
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
  await expect(
    page.getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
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

  await page.getByRole('button', { name: 'Warmup' }).press('Enter');
  await cancelDialog(page, 'lose progress beyond it');
  expect(moves).toHaveLength(2);
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await acceptDialog(page, 'Earlier sections are saved');
  await page.reload();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(
    page.getByRole('heading', { name: 'Learn', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Warmup' }).click();
  await acceptDialog(page);
  await expect(
    page.getByRole('heading', { name: 'Warmup', exact: true }),
  ).toBeFocused();
  expect(moves[2]).toMatchObject({
    action: 'back',
    section: 'warmup',
    confirmed: true,
  });
  await expect(
    page.getByRole('heading', { name: 'Warmup', exact: true }),
  ).toBeVisible();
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
        : { ...day, action: 'start' },
    );
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await expect(page.getByText(/Next lesson unlocks in 0h 0m/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Start', exact: true }),
  ).toHaveCount(0);
  await page.clock.fastForward(10_000);
  await expect(
    page.getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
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
  const undo = page.getByRole('button', { name: 'Will be sent back · Undo' });
  await requeue.press('Enter');
  await cancelDialog(page);
  await expect(undo).toHaveCount(0);
  await requeue.press('Enter');
  await acceptDialog(page);
  await undo.press('Enter');
  await expect(requeue).toBeFocused();
  await requeue.press('Enter');
  await acceptDialog(page);
  await expect(undo).toBeVisible();
  await page.getByRole('button', { name: 'Next character' }).press('Enter');
  await expect(page.getByText('Character 2 of 2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reveal' })).toBeFocused();
  await expect(page.getByText('车')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await acceptDialog(page);
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(page.getByText('Character 1 of 2')).toBeVisible();
  await expect(page.getByText('Vehicle')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reveal' }).press('Enter');
  await expect(undo).toHaveCount(0);
  await requeue.press('Enter');
  await acceptDialog(page);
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

  await page.getByRole('button', { name: 'Warmup' }).click();
  await acceptDialog(page);
  await page.getByRole('button', { name: 'Reveal' }).click();
  await expect(page.getByText('Sent back to To-Learn.')).toBeVisible();
  await expect(requeue).toHaveCount(0);
});

test('shows the next milestone and expands the full path on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  let milestones = [
    { id: 'city', goal: 'Find your way around a city.', remaining: 0 },
    {
      id: 'chat',
      goal: 'Follow a group chat about weekend plans.',
      remaining: 17,
    },
    {
      id: 'menu',
      goal: 'Read common dishes and drinks on a menu.',
      remaining: 1,
    },
    { id: 'delivery', goal: 'Read messages about deliveries.', remaining: 30 },
  ];
  await page.route('**/api/trpc/*', (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    return result(
      route,
      procedure === 'onboarding.getState'
        ? { nextStep: 'home' }
        : {
            ...day,
            action: 'start',
            progress: { ...day.progress, milestones },
          },
    );
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  const next = page.locator('.home-next-milestone');
  await expect(next).toContainText('Follow a group chat about weekend plans.');
  await expect(next).toContainText('17 characters to go');
  const path = page.getByRole('list', { name: 'Prioritized milestones' });
  await expect(path).toBeHidden();

  await page.getByText('All milestones (4)', { exact: true }).press('Enter');
  const items = path.getByRole('listitem');
  await expect(items).toContainText([
    'Reached',
    '17 characters left',
    '1 character left',
    '30 characters left',
  ]);
  const boxes = await items.evaluateAll((elements) =>
    elements.map((element) => {
      const { left, top, bottom } = element.getBoundingClientRect();
      return { left, top, bottom };
    }),
  );
  for (let index = 1; index < boxes.length; index += 1) {
    expect(boxes[index].left).toBe(boxes[0].left);
    expect(boxes[index].top).toBeGreaterThanOrEqual(boxes[index - 1].bottom);
  }
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('milestones.png') });

  milestones = milestones.map((item) => ({ ...item, remaining: 0 }));
  await page.reload();
  await expect(page.getByText('All milestones reached')).toBeVisible();
  await expect(next).toHaveCount(0);
});

for (const [width, height] of [
  [320, 900],
  [390, 600],
  [390, 900],
  [1024, 900],
])
  test(`keeps the Learn buttons still between cards at ${width}x${height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    const words = [
      ['汽车', 'qì chē', 'car'],
      ['汽水', 'qì shuǐ', 'soda; soft drink'],
      ['汽油', 'qì yóu', 'gasoline'],
      ['蒸汽', 'zhēng qì', 'steam'],
      ['汽船', 'qì chuán', 'steamboat'],
    ].map(([text, pinyin, gloss]) => ({
      id: text,
      text,
      pinyin,
      zhuyin: pinyin,
      gloss,
    }));
    const teaching = [0, 1, 3, 4, 5].map((count, index) => ({
      characterId: 'card-' + index,
      glyph: '汽',
      gloss: 'steam ' + index,
      pinyin: 'qì',
      zhuyin: 'ㄑㄧˋ',
      audioKey: null,
      compounds: words.slice(0, count),
    }));
    await page.route('**/api/trpc/*', (route) => {
      const procedure = new URL(route.request().url()).pathname
        .split('/')
        .at(-1);
      return result(
        route,
        procedure === 'onboarding.getState'
          ? { nextStep: 'home' }
          : procedure === 'home.getDashboard'
            ? { ...day, action: 'resume' }
            : {
                ...lesson,
                lesson: { ...lesson.lesson, section: 'learn' },
                teaching,
              },
      );
    });
    await page.goto('/home');
    await page.getByRole('button', { name: 'Sign in fixture' }).click();
    await page.getByRole('button', { name: 'Resume Lesson' }).click();
    const next = page.locator('.learn-actions .design-button--primary');
    const known = page.getByRole('button', {
      name: 'I Already Know This Character',
    });
    const positions = [];
    for (const [index, count] of [0, 1, 3, 4, 4].entries()) {
      await expect(
        page.getByRole('heading', { name: 'steam ' + index }),
      ).toBeVisible();
      await expect(page.locator('.learn-words li')).toHaveCount(count);
      positions.push(
        [await next.boundingBox(), await known.boundingBox()].map(({ y }) =>
          Math.round(y),
        ),
      );
      await page.screenshot({ path: info.outputPath(`learn-${count}.png`) });
      if (index < 4) await next.click();
    }
    expect(positions).toEqual(positions.map(() => positions[0]));
    expect(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth,
      ),
    ).toBe(width);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

test('keeps the finished flashcard buttons at the bottom of a phone screen', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 780 });
  let saves = 0;
  await page.route('**/api/trpc/*', (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    switch (procedure) {
      case 'onboarding.getState':
        return result(route, { nextStep: 'home' });
      case 'home.getDashboard':
        return result(route, { ...day, action: 'resume' });
      case 'practice.getWeekDeck':
        return result(route, {
          action: 'deck',
          week: '2026-03-02',
          track: 'mandarin-simplified',
          pronunciation: 'pinyin',
          cards: [
            {
              characterId: 'one',
              glyph: '汽',
              gloss: 'steam',
              pinyin: 'qì',
              zhuyin: 'ㄑㄧˋ',
              audioKey: null,
              learned: true,
              recent: [],
            },
          ],
        });
      case 'practice.recordPass':
        saves += 1;
        return saves === 1 ? route.abort() : result(route, {});
      default:
        throw new Error('Unexpected fixture procedure ' + procedure);
    }
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'This Week’s Flashcards' }).click();
  // Pressing a card must not flash a dark ring or tap overlay over it.
  const card = page.getByRole('button', { name: /Tap to Reveal/ });
  await card.hover();
  await page.mouse.down();
  expect(
    await card.evaluate((element) => {
      const style = globalThis.getComputedStyle(element);
      return {
        active: element.matches(':active'),
        ring: style.boxShadow,
        overlay: style.webkitTapHighlightColor,
      };
    }),
  ).toEqual({ active: true, ring: 'none', overlay: 'rgba(0, 0, 0, 0)' });
  // The card gives under the finger, then settles as the answer appears.
  const grid = page.locator('.review-card .design-grid');
  await expect(grid).toHaveCSS('transform', 'matrix(0.96, 0, 0, 0.96, 0, 0)');
  await page.mouse.up();
  await expect(grid).toHaveCSS('animation-name', 'review-settle');
  await expect(grid).toHaveCSS('transform', 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(grid).toHaveCSS('animation-name', 'none');
  await page.getByRole('button', { name: 'Got it' }).click();

  const saveAgain = page.getByRole('button', { name: 'Save again' });
  const again = page.getByRole('button', { name: 'Try Again' });
  const home = page.getByRole('button', { name: 'Return Home' });
  await expect(saveAgain).toBeVisible();
  await page.screenshot({ path: info.outputPath('finished-unsaved.png') });
  const failed = await again.boundingBox();
  const save = await saveAgain.boundingBox();
  expect(failed.y - (save.y + save.height)).toBeLessThan(20);

  await saveAgain.click();
  await expect(saveAgain).toHaveCount(0);
  const first = await again.boundingBox();
  const last = await home.boundingBox();
  expect(first.y).toBe(failed.y);
  expect(last.y - (first.y + first.height)).toBeLessThan(20);
  expect(last.y + last.height).toBeGreaterThan(740);
  expect(last.y + last.height).toBeLessThanOrEqual(780);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath('finished.png') });
});

test('keeps Back to library beside the All Flashcards practice title', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 393, height: 852 });
  const character = {
    characterId: 'one',
    glyph: '方',
    pinyin: 'fāng',
    zhuyin: 'ㄈㄤ',
    audioKey: null,
  };
  const reading = { track: 'mandarin-simplified', pronunciation: 'pinyin' };
  await page.route('**/api/trpc/*', (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    switch (procedure) {
      case 'onboarding.getState':
        return result(route, { nextStep: 'home' });
      case 'home.getDashboard':
        return result(route, { ...day, action: 'resume' });
      case 'library.listCharacters':
        return result(route, {
          ...reading,
          learned: 1,
          total: 1,
          items: [{ ...character, compounds: [] }],
          nextCursor: null,
          filters: { levels: [], milestones: [] },
        });
      case 'practice.getAllDeck':
        return result(route, {
          ...reading,
          cards: [{ ...character, gloss: 'direction; side; square' }],
        });
      default:
        throw new Error('Unexpected fixture procedure ' + procedure);
    }
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'All Flashcards' }).click();
  await page.getByRole('button', { name: 'Practice all characters' }).click();

  const title = page.getByRole('heading', { name: 'All Flashcards practice' });
  const back = page.getByRole('button', { name: 'Back to library' });
  const grid = page.locator('.review-card .design-grid');
  await expect(grid).toBeVisible();
  await page.screenshot({ path: info.outputPath('practice-front.png') });
  const backBox = await back.boundingBox();
  const titleBox = await title.boundingBox();
  expect(backBox.x + backBox.width).toBeLessThanOrEqual(titleBox.x);
  expect(backBox.y).toBeLessThan(titleBox.y + titleBox.height);
  expect(backBox.y + backBox.height).toBeGreaterThan(titleBox.y);

  const front = await grid.boundingBox();
  await page.getByRole('button', { name: /Tap to Reveal/ }).click();
  await expect(
    page.getByRole('button', { name: 'Next character' }),
  ).toBeVisible();
  // The card settles for a moment after the press.
  await expect.poll(() => grid.boundingBox()).toEqual(front);
  expect(await back.boundingBox()).toEqual(backBox);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath('practice-back.png') });

  await back.click();
  await expect(
    page.getByRole('heading', { name: 'All Flashcards', exact: true }),
  ).toBeFocused();
});
