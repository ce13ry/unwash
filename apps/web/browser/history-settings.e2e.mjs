import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('opens a saved Sunday report from history and saves learning settings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  const headers = (route) => ({
    ...route.request().headers(),
    authorization: 'Bearer history',
  });
  await page.route('**/api/trpc/*', (route) =>
    route.continue({ headers: headers(route) }),
  );
  const saves = [];
  await page.route('**/api/trpc/settings.updateBundleSize', async (route) => {
    saves.push(route.request().postDataJSON());
    const response = await route.fetch({ headers: headers(route) });
    expect(response.ok()).toBe(true);
    return saves.length === 1 ? route.abort() : route.fulfill({ response });
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  const history = page.getByRole('button', { name: 'Activity history' });
  // Only the button opens the calendar, not the rest of the card.
  const week = await page.locator('.home-week').boundingBox();
  await page.mouse.click(week.x + week.width / 2, week.y + week.height / 2);
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();
  await history.click();
  await expect(
    page.getByRole('heading', { name: 'Activity history' }),
  ).toBeFocused();
  await expect(page.getByText('1 day learned')).toBeVisible();
  await page.getByRole('button', { name: 'Previous month' }).press('Enter');
  await page.getByRole('button', { name: 'Next month' }).press('Enter');
  const sunday = page.getByRole('button', {
    name: /Sunday.*View weekly report/,
  });
  await sunday.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Weekly report' }),
  ).toBeFocused();
  await expect(page.getByRole('definition')).toHaveText(['1', '3', '3', '0']);
  await page.getByRole('button', { name: 'Back to calendar' }).press('Enter');
  await expect(sunday).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await expect(history).toBeFocused();

  const settings = page.getByRole('button', { name: 'Settings' });
  await settings.press('Enter');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeFocused();
  await page.getByLabel('New characters per lesson').selectOption('10');
  const savePace = page.getByRole('button', { name: 'Save lesson size' });
  await savePace.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'Settings could not be saved. Try again.',
  );
  await savePace.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Daily lesson size saved.');
  expect(saves[1]).toEqual(saves[0]);
  await page.getByLabel('Learning time zone').fill('America/Los_Angeles');
  await page
    .getByRole('button', { name: 'Schedule time zone change' })
    .press('Enter');
  await expect(
    page.getByText(/Switches to America\/Los_Angeles/),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await expect(settings).toBeFocused();
  await settings.press('Enter');
  await expect(page.getByLabel('New characters per lesson')).toHaveValue('10');
});

test('reorders milestones in Settings by dragging blocks', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  const milestones = [
    { id: 'chat', goal: 'Follow a group chat about weekend plans.' },
    { id: 'menu', goal: 'Read common dishes and drinks on a menu.' },
    { id: 'city', goal: 'Find your way around a city.' },
  ];
  await page.route('**/api/trpc/*', (route) =>
    route.continue({
      headers: {
        ...route.request().headers(),
        authorization: 'Bearer history',
      },
    }),
  );
  await page.route(/\/api\/trpc\/settings\.get(\?|$)/, (route) =>
    route.fulfill({
      json: {
        result: {
          data: {
            pace: 5,
            timezone: 'UTC',
            pending: null,
            ranking: { releaseId: 'release-fixture', milestones },
          },
        },
      },
    }),
  );
  const saves = [];
  await page.route('**/api/trpc/settings.reorderMilestones*', (route) => {
    const { releaseId, ranking } = route.request().postDataJSON();
    saves.push({ releaseId, ranking });
    return route.fulfill({
      json: { result: { data: { releaseId, ranking } } },
    });
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'Settings' }).press('Enter');

  const blocks = page.locator('.plan-rank li');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const handle = (goal) => button('Reorder: ' + goal);
  const save = button('Save milestone order');
  const status = (text) => page.getByRole('status').filter({ hasText: text });
  await expect(blocks).toHaveText([/^1\s*Follow/, /^2\s*Read/, /^3\s*Find/]);
  await expect(save).toBeDisabled();

  // Keyboard: leaving or saving waits until the milestone is dropped.
  await handle(milestones[1].goal).press('Space');
  await expect(status('position 2 of 3')).toBeAttached();
  await expect(button('Back to Home')).toBeDisabled();
  await page.keyboard.press('ArrowUp');
  await expect(status('Over position 1 of 3')).toBeAttached();
  await expect(save).toBeDisabled();
  await page.keyboard.press('Space');
  await expect(status('Moved to position 1 of 3')).toBeAttached();
  await expect(handle(milestones[1].goal)).toBeFocused();
  await expect(button('Back to Home')).toBeEnabled();
  await expect(blocks).toHaveText([/^1\s*Read/, /^2\s*Follow/, /^3\s*Find/]);

  // Pointer: drag the last milestone to the top.
  await handle(milestones[2].goal).scrollIntoViewIfNeeded();
  const from = await handle(milestones[2].goal).boundingBox();
  const to = await handle(milestones[1].goal).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 10, { steps: 10 });
  await expect(status('Over position 1 of 3')).toBeAttached();
  await page.mouse.up();
  await expect(blocks).toHaveText([/^1\s*Find/, /^2\s*Read/, /^3\s*Follow/]);

  await save.press('Enter');
  await expect(status('Milestone order saved.')).toBeVisible();
  expect(saves).toEqual([
    { releaseId: 'release-fixture', ranking: ['city', 'menu', 'chat'] },
  ]);
  await expect(save).toBeDisabled();
  const paceBox = await page
    .getByLabel('New characters per lesson')
    .boundingBox();
  expect(paceBox.height).toBeGreaterThanOrEqual(44);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
});
