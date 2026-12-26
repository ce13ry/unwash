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
  await history.press('Enter');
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
  await expect(page.getByText(/10 new characters per day/)).toBeVisible();
});
