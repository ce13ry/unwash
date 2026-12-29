import { URL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function routePlan(
  context,
  eligible,
  { dropFirstSave = false, saved = {} } = {},
) {
  const plan = {
    revision: null,
    preferenceRevision: null,
    placementRevision: 'placement-fixture',
    track: 'mandarin-simplified',
    pronunciation: 'pinyin',
    start: { ordinal: 1, label: 'HSK 1' },
    targets: [
      { ordinal: 1, label: 'HSK 1' },
      { ordinal: 2, label: 'HSK 2' },
    ],
    target: null,
    pace: null,
    eligible: [],
    ranking: null,
  };
  Object.assign(plan, saved);
  const rankAttempts = [];
  const rankings = [];
  await context.route('**/api/trpc/onboarding.*', async (route) => {
    const endpoint = new URL(route.request().url()).pathname.split('.').at(-1);
    if (endpoint === 'getState') {
      await route.fulfill({
        json: {
          result: {
            data: {
              nextStep: 'plan',
              track: 'mandarin-simplified',
              pronunciation: 'pinyin',
            },
          },
        },
      });
      return;
    }
    if (route.request().method() === 'POST') {
      const input = route.request().postDataJSON();
      if (endpoint === 'rankMilestones') {
        rankAttempts.push(input.operationId);
        rankings.push(input.ranking);
      }
      if (input.operationId !== plan.revision) {
        if (input.revision !== plan.revision) {
          await route.fulfill({ status: 409, json: {} });
          return;
        }
        expect(input.placementRevision).toBe(plan.placementRevision);
        plan.revision = input.operationId;
        if (endpoint === 'savePlan') {
          plan.target = input.target;
          plan.pace = input.pace;
          plan.eligible = eligible;
        } else {
          plan.ranking = input.ranking;
          if (dropFirstSave && rankAttempts.length === 1) {
            await route.abort();
            return;
          }
        }
      }
    }
    await route.fulfill({ json: { result: { data: plan } } });
  });
  return { plan, rankAttempts, rankings };
}

const threeMilestones = [
  { id: 'station', goal: 'Read a station sign' },
  { id: 'message', goal: 'Read a family message' },
  { id: 'menu', goal: 'Read a menu' },
];

/** Opens the ranking step with a target and pace already saved. */
async function openRanking(page, eligible = threeMilestones) {
  const fixture = await routePlan(page.context(), eligible, {
    saved: { revision: 'plan-fixture', target: 2, pace: 5, eligible },
  });
  await page.goto('/onboarding');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await expect(
    page.getByRole('heading', { name: 'Rank your milestones' }),
  ).toBeFocused();
  return fixture;
}

const handleFor = (page, goal) =>
  page.getByRole('button', { name: `Reorder: ${goal}`, exact: true });
const statusWith = (page, text) =>
  page.getByRole('status').filter({ hasText: text });

function expectOrder(page, goals) {
  return expect
    .poll(() =>
      page
        .getByRole('button', { name: /^Reorder: / })
        .evaluateAll((handles) =>
          handles.map((handle) =>
            handle.getAttribute('aria-label').replace('Reorder: ', ''),
          ),
        ),
    )
    .toEqual(goals);
}

async function centerOf(locator) {
  const { x, y, width, height } = await locator.boundingBox();
  return { x: x + width / 2, y: y + height / 2 };
}

test('ranks milestones by keyboard and pointer, resumes, and retries without replacing a newer ranking', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const { rankAttempts } = await routePlan(context, threeMilestones, {
    dropFirstSave: true,
  });

  await page.goto('/onboarding');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByLabel('Target level').selectOption({ label: 'HSK 2' });
  await page.getByLabel('New characters per day').selectOption('6');
  await page.getByRole('button', { name: 'Continue to milestones' }).click();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Rank your milestones' }),
  ).toBeFocused();
  const other = await context.newPage();
  await other.goto('/onboarding');
  await expect(
    other.getByRole('heading', { name: 'Rank your milestones' }),
  ).toBeVisible();

  const handle = handleFor(page, 'Read a family message');
  await handle.focus();
  await page.keyboard.press('Space');
  await expect(statusWith(page, 'position 2 of 3')).toBeAttached();
  await page.keyboard.press('ArrowUp');
  await expect(statusWith(page, 'Over position 1 of 3')).toBeAttached();
  await page.keyboard.press('Space');
  await expect(statusWith(page, 'Moved to position 1 of 3')).toBeAttached();
  await expect(handle).toBeFocused();

  const station = handleFor(page, 'Read a station sign');
  await station.focus();
  await page.keyboard.press('Space');
  await expect(statusWith(page, 'position 2 of 3')).toBeAttached();
  await page.keyboard.press('ArrowDown');
  await expect(statusWith(page, 'Over position 3 of 3')).toBeAttached();
  await page.keyboard.press('Space');
  await expect(statusWith(page, 'Moved to position 3 of 3')).toBeAttached();
  await expect(station).toBeFocused();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(page.locator('.plan-rank li')).toHaveText([
    /^1\s*Read a family message/,
    /^2\s*Read a menu/,
    /^3\s*Read a station sign/,
  ]);
  const controls = page.getByRole('button', { name: /^Reorder: / });
  await expect(controls).toHaveCount(3);
  for (const control of await controls.all()) {
    const { width, height } = await control.boundingBox();
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth ===
        globalThis.document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await page.getByRole('button', { name: 'Save learning plan' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Your plan could not be saved',
  );
  await page.getByRole('button', { name: 'Save learning plan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Learning plan saved' }),
  ).toBeFocused();
  expect(rankAttempts[1]).toBe(rankAttempts[0]);
  const order = ['Read a family message', 'Read a menu', 'Read a station sign'];
  await expect(page.getByRole('listitem')).toHaveText(order);
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveText(order);

  await other.getByRole('button', { name: 'Save learning plan' }).click();
  await expect(other.getByRole('alert')).toContainText(
    'Your plan may have changed',
  );
  await expect(other.getByRole('listitem')).toHaveText(order);
});

test('lines up the saved plan with the page edges', async ({ page }) => {
  await page.setViewportSize({ width: 403, height: 895 });
  await openRanking(page);
  const box = (name) => page.getByRole('button', { name }).boundingBox();
  const save = await box('Save learning plan');
  const edit = await box('Edit target and pace');
  expect([edit.x, edit.width]).toEqual([save.x, save.width]);
  await page.getByRole('button', { name: 'Save learning plan' }).click();
  const confirm = await box('Confirm and finish setup');
  for (const name of ['Edit target and pace', 'Edit milestone order']) {
    const { x, width } = await box(name);
    expect({ x, width }).toEqual({ x: confirm.x, width: confirm.width });
  }
  const signOut = await box('Sign out');
  const card = await page.locator('.design-card').first().boundingBox();
  expect(signOut.x + signOut.width).toBeCloseTo(card.x + card.width, 0);
  await page.getByText('Delete account', { exact: true }).click();
  const field = await page.getByLabel('Type DELETE to confirm').boundingBox();
  expect(field.height).toBeGreaterThanOrEqual(44);
});

test('drags a milestone with a mouse', async ({ page }) => {
  const { rankings } = await openRanking(page);
  const from = await centerOf(handleFor(page, 'Read a menu'));
  const to = await centerOf(handleFor(page, 'Read a station sign'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y - 10, { steps: 10 });
  await expect(statusWith(page, 'Over position 1 of 3')).toBeAttached();
  await page.mouse.up();
  await expectOrder(page, [
    'Read a menu',
    'Read a station sign',
    'Read a family message',
  ]);
  await page.getByRole('button', { name: 'Save learning plan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Learning plan saved' }),
  ).toBeFocused();
  expect(rankings).toEqual([['menu', 'station', 'message']]);
});

test('drags a milestone by touch and still scrolls from the text', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    hasTouch: true,
    viewport: { width: 320, height: 480 },
  });
  const page = await context.newPage();
  await openRanking(page);
  const client = await context.newCDPSession(page);
  const touch = (type, point) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: point ? [point] : [],
    });
  async function swipe(from, to) {
    await touch('touchStart', from);
    for (let step = 1; step <= 10; step++)
      await touch('touchMove', {
        x: from.x + ((to.x - from.x) * step) / 10,
        y: from.y + ((to.y - from.y) * step) / 10,
      });
    await touch('touchEnd');
  }
  const original = threeMilestones.map(({ goal }) => goal);

  await page.evaluate(() => globalThis.scrollTo(0, 0));
  const goal = page.getByText('Read a station sign', { exact: true });
  await goal.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => globalThis.scrollY);
  const text = await centerOf(goal);
  await swipe(text, { x: text.x, y: text.y - 120 });
  await expect
    .poll(() => page.evaluate(() => globalThis.scrollY))
    .toBeGreaterThan(before);
  await expectOrder(page, original);

  await handleFor(page, 'Read a family message').scrollIntoViewIfNeeded();
  await handleFor(page, 'Read a station sign').scrollIntoViewIfNeeded();
  const from = await centerOf(handleFor(page, 'Read a station sign'));
  const to = await centerOf(handleFor(page, 'Read a family message'));
  await swipe(from, { x: to.x, y: to.y + 5 });
  await expectOrder(page, [
    'Read a family message',
    'Read a station sign',
    'Read a menu',
  ]);
  await context.close();
});

test('cancels a keyboard move and blocks saving until it ends', async ({
  page,
}) => {
  await openRanking(page);
  const handle = handleFor(page, 'Read a family message');
  const save = page.getByRole('button', { name: 'Save learning plan' });
  const edit = page.getByRole('button', { name: 'Edit target and pace' });
  await handle.focus();
  await page.keyboard.press('Space');
  await expect(save).toBeDisabled();
  await expect(edit).toBeDisabled();
  await page.keyboard.press('ArrowUp');
  await expect(statusWith(page, 'Over position 1 of 3')).toBeAttached();
  await page.keyboard.press('ArrowDown');
  await expect(statusWith(page, 'Over position 2 of 3')).toBeAttached();
  await page.keyboard.press('Escape');
  await expect(statusWith(page, 'Returned to position 2 of 3')).toBeAttached();
  await expect(save).toBeEnabled();
  await expect(edit).toBeEnabled();
  await expect(handle).toBeFocused();
  await expectOrder(
    page,
    threeMilestones.map(({ goal }) => goal),
  );
});

test('confirms a keyboard pickup to screen readers', async ({ page }) => {
  await openRanking(page);
  await handleFor(page, 'Read a family message').focus();
  await page.keyboard.press('Space');
  await expect(
    page.getByRole('button', { name: 'Save learning plan' }),
  ).toBeDisabled();
  // The pickup message must outlast the library's first position update.
  await page.waitForTimeout(300);
  await expect(statusWith(page, 'Picked up.')).toBeAttached();
});

test('shows each milestone as its own block', async ({ page }) => {
  await openRanking(page);
  const blocks = await page
    .locator('.plan-rank li')
    .evaluateAll((rows) =>
      rows.map((row) => globalThis.getComputedStyle(row).borderTopStyle),
    );
  expect(blocks).toEqual(['solid', 'solid', 'solid']);
});

test('ignores a tap on a handle', async ({ page }) => {
  await openRanking(page);
  await handleFor(page, 'Read a menu').click();
  await expectOrder(
    page,
    threeMilestones.map(({ goal }) => goal),
  );
  await expect(statusWith(page, 'Moved to')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Save learning plan' }),
  ).toBeEnabled();
});

test('reaches the top of a long list', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const eligible = Array.from({ length: 13 }, (_, index) => ({
    id: `goal-${index + 1}`,
    goal: `Read text number ${index + 1}`,
  }));
  await openRanking(page, eligible);
  const last = handleFor(page, 'Read text number 13');
  await last.scrollIntoViewIfNeeded();
  const from = await centerOf(last);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, 10, { steps: 10 });
  // Held above the list, the milestone takes the first position.
  await expect
    .poll(() => page.evaluate(() => globalThis.scrollY), { timeout: 15_000 })
    .toBe(0);
  await expect(statusWith(page, 'Over position 1 of 13')).toBeAttached();
  await page.mouse.up();
  await expectOrder(page, [
    'Read text number 13',
    ...eligible.slice(0, 12).map(({ goal }) => goal),
  ]);
});

test('shows one milestone without reorder controls', async ({ page }) => {
  const { rankings } = await openRanking(page, threeMilestones.slice(0, 1));
  await expect(
    page.getByText('Read a station sign', { exact: true }),
  ).toBeVisible();
  const row = page.getByRole('listitem');
  await expect(row).toHaveCount(1);
  await expect(row.getByRole('button')).toHaveCount(0);
  await expect(row.getByRole('combobox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save learning plan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Learning plan saved' }),
  ).toBeFocused();
  expect(rankings).toEqual([['station']]);
});

test('moves rows without animation when reduced motion is on', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openRanking(page);
  await handleFor(page, 'Read a family message').focus();
  await page.keyboard.press('Space');
  await expect(statusWith(page, 'position 2 of 3')).toBeAttached();
  await page.keyboard.press('ArrowUp');
  await expect(statusWith(page, 'Over position 1 of 3')).toBeAttached();
  const durations = await page
    .locator('.plan-rank li')
    .evaluateAll((rows) =>
      rows.map((row) => globalThis.getComputedStyle(row).transitionDuration),
    );
  expect(durations).toEqual(['0s', '0s', '0s']);
});

test('protects Home, retries final confirmation, and sends a second tab to the committed profile', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const ready = {
    track: 'mandarin-simplified',
    pronunciation: 'pinyin',
    start: 'HSK 1',
    target: 'HSK 2',
    pace: 7,
  };
  const plan = {
    revision: 'ranked-fixture',
    preferenceRevision: 'preferences-fixture',
    placementRevision: 'placement-fixture',
    track: ready.track,
    pronunciation: ready.pronunciation,
    pace: ready.pace,
    start: { ordinal: 1, label: ready.start },
    target: 2,
    targets: [{ ordinal: 2, label: ready.target }],
    eligible: [{ id: 'transit', goal: 'Read transit signs' }],
    ranking: ['transit'],
  };
  let completed = false;
  let homeRequests = 0;
  const attempts = [];
  await context.route('**/api/trpc/**', async (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    expect(route.request().headers().authorization).toBe('Bearer fixture');
    if (procedure === 'onboarding.getState') {
      await route.fulfill({
        json: { result: { data: { nextStep: completed ? 'home' : 'plan' } } },
      });
    } else if (procedure === 'onboarding.getPlan') {
      expect(completed).toBe(false);
      await route.fulfill({ json: { result: { data: plan } } });
    } else if (procedure === 'onboarding.confirmOnboarding') {
      const input = route.request().postDataJSON();
      expect(input).toMatchObject({
        revision: plan.revision,
        preferenceRevision: plan.preferenceRevision,
        placementRevision: plan.placementRevision,
      });
      attempts.push(input.operationId);
      if (!completed) {
        completed = true;
        await route.abort();
      } else {
        await route.fulfill({
          json: { result: { data: { completed: true } } },
        });
      }
    } else if (procedure === 'settings.get') {
      await route.abort();
    } else {
      expect(procedure).toBe('home.getDashboard');
      expect(completed).toBe(true);
      homeRequests++;
      await route.fulfill({
        json: {
          result: {
            data: {
              profile: ready,
              action: 'unavailable',
              timezone: 'UTC',
              progress: null,
              week: [],
              serverNow: '2026-12-25T12:00:00Z',
              nextUnlock: '2026-12-26T00:00:00Z',
            },
          },
        },
      });
    }
  });

  await page.goto('/home');
  await expect(
    page.getByRole('button', { name: 'Sign in fixture' }),
  ).toBeVisible();
  expect(homeRequests).toBe(0);
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(
    page.getByRole('heading', { name: 'Learning plan saved' }),
  ).toBeVisible();
  expect(homeRequests).toBe(0);
  const other = await context.newPage();
  await other.goto('/onboarding');
  await expect(
    other.getByRole('button', { name: 'Confirm and finish setup' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Confirm and finish setup' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Setup could not be confirmed',
  );
  await page.getByRole('button', { name: 'Confirm and finish setup' }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeFocused();
  expect(attempts).toEqual([attempts[0], attempts[0]]);
  await expect(other.getByRole('heading', { name: 'Progress' })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await other.goto('/onboarding/placement');
  await expect(other).toHaveURL(/\/home$/);
  await expect(
    other.getByRole('button', { name: 'Confirm and finish setup' }),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('HSK 1 to HSK 2', { exact: true })).toBeVisible();
  // Signing out works even when the settings cannot load.
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    other.getByRole('button', { name: 'Sign in fixture' }),
  ).toBeVisible();
});
