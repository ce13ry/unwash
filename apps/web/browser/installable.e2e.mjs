import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { URL } from 'node:url';
import { smallTouchTargets } from './touch-targets.mjs';

const insets = { top: 47, right: 0, bottom: 34, left: 0 };
const result = (route, data) => route.fulfill({ json: { result: { data } } });
const dashboard = {
  profile: {
    track: 'mandarin-simplified',
    pronunciation: 'pinyin',
    start: 'HSK 1',
    target: 'HSK 2',
    pace: 5,
  },
  action: 'resume',
  timezone: 'UTC',
  localDate: '2026-03-07',
  serverNow: '2026-03-07T07:00:00Z',
  nextUnlock: '2026-03-08T00:00:00Z',
  hasFinishedMilestones: false,
  progress: { learned: 2, target: 20, milestones: [] },
  week: [],
};
const teaching = Array.from({ length: 2 }, (_, index) => ({
  characterId: 'card-' + index,
  glyph: '汽',
  gloss: 'steam ' + index,
  pinyin: 'qì',
  zhuyin: 'ㄑㄧˋ',
  audioKey: null,
  compounds: ['汽车', '汽水', '汽油', '蒸汽'].map((text) => ({
    id: text,
    text,
    pinyin: 'qì chē',
    zhuyin: 'ㄑㄧˋ ㄔㄜ',
    gloss: 'example meaning',
  })),
}));
const responses = {
  'onboarding.getState': { nextStep: 'home' },
  'home.getDashboard': dashboard,
  'settings.get': {
    pace: 5,
    timezone: 'UTC',
    pending: null,
    ranking: { releaseId: 'fixture', milestones: [] },
  },
  'reminders.getDevice': {
    minuteOfDay: 1020,
    enabled: false,
    publicKey: 'AQID',
  },
  'lesson.getToday': {
    action: 'lesson',
    track: 'mandarin-simplified',
    pronunciation: 'pinyin',
    warmup: [],
    lesson: {
      id: 'fixture',
      localDate: '2026-03-07',
      completed: false,
      section: 'learn',
      revision: null,
    },
    items: teaching.map(({ characterId }, index) => ({
      characterId,
      position: index + 1,
    })),
    teaching,
    review: [],
    reading: [],
  },
};

async function openHome(page, home = dashboard) {
  await page.route('**/api/trpc/*', (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    return result(
      route,
      procedure === 'home.getDashboard' ? home : responses[procedure],
    );
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
}

const offerInstall = (page) =>
  page.evaluate(() => {
    const event = new globalThis.Event('beforeinstallprompt', {
      cancelable: true,
    });
    event.prompt = async () => {
      globalThis.installPrompts = (globalThis.installPrompts ?? 0) + 1;
    };
    globalThis.dispatchEvent(event);
  });

const help = (page) => page.getByRole('region', { name: 'Install the app' });

async function checkScreen(page, width) {
  expect(await smallTouchTargets(page)).toEqual([]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(width);
}

// Headless browsers refuse notifications, so tests choose the permission.
const setPermission = (page, permission) =>
  page.addInitScript((value) => {
    Object.defineProperty(globalThis.Notification, 'permission', {
      get: () => value,
    });
  }, permission);
const reminders = (page) =>
  page.getByRole('region', { name: 'Daily reminder' });

for (const width of [320, 390]) {
  test(`offers reminders on Home at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await setPermission(page, 'default');
    await openHome(page);
    const offer = reminders(page);
    await expect(
      offer.getByRole('button', { name: 'Turn on reminders' }),
    ).toBeVisible();
    await checkScreen(page, width);
    await offer.getByRole('button', { name: 'Not now' }).click();
    await expect(offer).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Resume Lesson' }),
    ).toBeVisible();
    await expect(offer).toHaveCount(0);
  });

  test(`shows reminder settings at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await setPermission(page, 'default');
    await openHome(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(
      reminders(page).getByRole('button', { name: 'Turn on reminders' }),
    ).toBeVisible();
    await expect(reminders(page).getByLabel('Reminder time')).toHaveValue(
      '1020',
    );
    await checkScreen(page, width);
  });

  test(`offers installation in Settings at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openHome(page);
    // The browser makes its offer before the learner opens Settings.
    await offerInstall(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    const install = help(page).getByRole('button', { name: 'Install Unwash' });
    await expect(install).toBeVisible();
    await checkScreen(page, width);
    await install.click();
    await expect(help(page)).toHaveCount(0);
    expect(await page.evaluate(() => globalThis.installPrompts)).toBe(1);

    await offerInstall(page);
    await expect(install).toBeVisible();
    await page.evaluate(() =>
      globalThis.dispatchEvent(new globalThis.Event('appinstalled')),
    );
    await expect(help(page)).toHaveCount(0);
  });

  test.describe(`iPhone at ${width}px`, () => {
    test.use({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
      viewport: { width, height: 844 },
    });

    test('shows the Share steps', async ({ page }) => {
      await openHome(page);
      await page.getByRole('button', { name: 'Settings' }).click();
      await expect(help(page)).toContainText('Add to Home Screen');
      await expect(help(page).getByRole('button')).toHaveCount(0);
      await expect(reminders(page)).toContainText(
        'add Unwash to your Home Screen',
      );
      await checkScreen(page, width);
    });

    test('hides the steps in the installed app', async ({ page }) => {
      await page.addInitScript(() => {
        const matchMedia = globalThis.matchMedia.bind(globalThis);
        globalThis.matchMedia = (query) =>
          matchMedia(query === '(display-mode: standalone)' ? 'all' : query);
      });
      await openHome(page);
      await page.getByRole('button', { name: 'Settings' }).click();
      await expect(page.getByText('Content credits')).toBeVisible();
      await expect(help(page)).toHaveCount(0);
    });
  });
}

test('shows no install help when the browser cannot install', async ({
  page,
}) => {
  await openHome(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('Content credits')).toBeVisible();
  await expect(help(page)).toHaveCount(0);
});

async function setInsets(page, values) {
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setSafeAreaInsetsOverride', { insets: values });
}

for (const [width, height, area] of [
  [320, 568, insets],
  [390, 844, insets],
  [844, 390, { top: 0, right: 47, bottom: 21, left: 47 }],
])
  test(`keeps controls inside the safe area at ${width}x${height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    await setInsets(page, area);
    async function inside(name) {
      // Fixed and sticky controls must clear the edges at both scroll ends.
      for (const end of [0, 1]) {
        await page.evaluate(
          (value) =>
            globalThis.scrollTo(
              0,
              value * globalThis.document.documentElement.scrollHeight,
            ),
          end,
        );
        const outside = await page.evaluate(
          ({ area, end }) => {
            const { innerWidth, innerHeight, document } = globalThis;
            return [...document.querySelectorAll('button, a, input, select')]
              .filter((element) => element.checkVisibility())
              .map((element) => ({
                name: element.ariaLabel ?? element.textContent,
                sticky: Boolean(element.closest('.learn-actions')),
                box: element.getBoundingClientRect(),
              }))
              .filter(
                ({ box, sticky }) =>
                  box.width > 0 &&
                  (box.left < area.left ||
                    box.right > innerWidth - area.right ||
                    (end === 0 && box.top < area.top) ||
                    ((end === 1 || (sticky && innerHeight >= 576)) &&
                      box.bottom > innerHeight - area.bottom)),
              )
              .map((item) => item.name);
          },
          { area, end },
        );
        expect(outside, name).toEqual([]);
      }
      await page.screenshot({
        path: info.outputPath(`${name}-${width}.png`),
      });
      await checkScreen(page, width);
    }
    await openHome(page);
    await expect(
      page.getByRole('button', { name: 'Resume Lesson' }),
    ).toBeVisible();
    await inside('home');
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(
      page.getByRole('button', { name: 'Save lesson size' }),
    ).toBeVisible();
    await inside('settings');
    await page.getByRole('button', { name: 'Back to Home' }).click();
    await page.getByRole('button', { name: 'Resume Lesson' }).click();
    await expect(page.getByRole('heading', { name: 'steam 0' })).toBeVisible();
    await inside('learn');
  });

const fullHome = {
  ...dashboard,
  profile: { ...dashboard.profile, start: 'HSK 2', target: 'HSK 4' },
  action: 'start',
  localDate: '2026-03-08',
  progress: {
    learned: 0,
    target: 725,
    levels: [
      { label: 'HSK 3', learned: 0, target: 284 },
      { label: 'HSK 4', learned: 0, target: 441 },
    ],
    milestones: Array.from({ length: 4 }, (_, index) => ({
      id: 'goal-' + index,
      goal: 'Follow a group chat about weekend plans.',
      remaining: 90,
    })),
  },
  week: Array.from({ length: 7 }, (_, index) => ({
    date: '2026-03-0' + (index + 2),
    weekday: index + 1,
    current: index === 6,
    state: 'open',
  })),
};
const completedHome = {
  ...fullHome,
  action: 'completed',
  completedLessonId: 'fixture',
};

// Screen sizes and safe areas of iPhones with a home indicator.
for (const [width, height, top] of [
  [375, 812, 50],
  [390, 844, 47],
  [393, 852, 59],
  [402, 874, 62],
  [440, 956, 62],
]) {
  const scrollable = (page) =>
    page.evaluate(
      () =>
        globalThis.document.documentElement.scrollHeight -
        globalThis.innerHeight,
    );
  for (const [state, home] of [
    ['before the lesson', fullHome],
    ['after the lesson', completedHome],
    [
      'with finished milestones',
      { ...completedHome, hasFinishedMilestones: true },
    ],
  ])
    test(`Home ${state} fits a ${width}x${height} phone`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height });
      await setInsets(page, { top, right: 0, bottom: 34, left: 0 });
      await openHome(page, home);
      const last = page.getByRole('button', { name: 'All Flashcards' });
      await expect(last).toBeVisible();
      await page.screenshot({ path: info.outputPath('home-fits.png') });
      expect(await scrollable(page)).toBe(0);
      const { y, height: size } = await last.boundingBox();
      expect(y + size).toBeLessThanOrEqual(height - 34);
      await checkScreen(page, width);
    });

  test(`a Learn card with four words fits a ${width}x${height} phone`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    await setInsets(page, { top, right: 0, bottom: 34, left: 0 });
    await openHome(page);
    await page.getByRole('button', { name: 'Resume Lesson' }).click();
    await expect(page.getByRole('heading', { name: 'steam 0' })).toBeVisible();
    await page.screenshot({ path: info.outputPath('learn-fits.png') });
    expect(await scrollable(page)).toBe(0);
  });
}

for (const top of [0, 59])
  test(`a solid strip backs the status bar in the installed app with a ${top}px inset`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await setInsets(page, { top, right: 0, bottom: 34, left: 0 });
    await openHome(page);
    const settings = page.getByRole('button', { name: 'Settings' });
    await expect(settings).toBeVisible();
    const backing = page.locator('.status-bar-backing');
    await expect(backing).toBeHidden();

    // Chromium cannot emulate an installed app, so turn on its styles directly.
    const rules = await page.evaluate(() => {
      const installed = [...globalThis.document.styleSheets]
        .flatMap(({ cssRules }) => [...cssRules])
        .filter(({ media }) => media?.mediaText.includes('standalone'));
      for (const { media } of installed) media.mediaText = 'all';
      return installed.length;
    });
    expect(rules).toBe(1);
    await expect(backing).toBeVisible();
    await expect(backing).toHaveCSS('position', 'fixed');
    const height = Math.max(top, 12);
    expect(await backing.boundingBox()).toEqual({
      x: 0,
      y: 0,
      width: 393,
      height,
    });
    // iOS picks the element at the middle of the top edge and needs it opaque.
    expect(
      await backing.evaluate((element) => ({
        onTop: globalThis.document.elementFromPoint(196, 4) === element,
        matchesPage:
          globalThis.getComputedStyle(element).backgroundColor ===
          globalThis.getComputedStyle(globalThis.document.documentElement)
            .backgroundColor,
      })),
    ).toEqual({ onTop: true, matchesPage: true });
    expect((await settings.boundingBox()).y).toBeGreaterThanOrEqual(height);
    await page.screenshot({ path: info.outputPath('installed-home.png') });
  });

test.describe('touch gestures', () => {
  test.use({
    viewport: { width: 393, height: 600 },
    hasTouch: true,
    isMobile: true,
  });

  test('a finger moves the page only up and down', async ({ page }) => {
    await openHome(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(
      page.getByRole('button', { name: 'Save lesson size' }),
    ).toBeVisible();
    const session = await page.context().newCDPSession(page);
    // Each finger is [start x, start y, distance x, distance y].
    async function move(...fingers) {
      const steps = 10;
      const points = (step) =>
        fingers.map(([x, y, dx, dy], id) => ({
          x: x + (dx * step) / steps,
          y: y + (dy * step) / steps,
          id,
        }));
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: points(0),
      });
      for (let step = 1; step <= steps; step += 1)
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: points(step),
        });
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    }
    const view = () =>
      page.evaluate(() => ({
        scale: globalThis.visualViewport.scale,
        left: globalThis.visualViewport.pageLeft,
      }));

    // A zoomed page can be dragged in every direction.
    await move([180, 300, -100, 0], [220, 300, 100, 0]);
    await move([300, 300, -200, 0]);
    await page.waitForTimeout(300);
    expect(await view()).toEqual({ scale: 1, left: 0 });

    await move([200, 400, 0, -200]);
    await expect
      .poll(() => page.evaluate(() => globalThis.scrollY))
      .toBeGreaterThan(50);
    expect(await view()).toEqual({ scale: 1, left: 0 });
    // The page stops at its ends instead of bouncing.
    await expect(page.locator('html')).toHaveCSS('overscroll-behavior', 'none');
  });
});
