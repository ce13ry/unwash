import { expect, test } from '@playwright/test';

test('opens four isolated local scenarios from the menu', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/scenarios');
  const onboarding = page.getByRole('button', { name: /Fresh onboarding/ });
  await onboarding.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Choose your Mandarin track' }),
  ).toBeVisible();
  const firstSession = await page.evaluate(() =>
    globalThis.localStorage.getItem('p1-fixture-session'),
  );
  expect(firstSession).toMatch(/^manual-/);
  await page.goBack();
  await onboarding.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Choose your Mandarin track' }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      globalThis.localStorage.getItem('p1-fixture-session'),
    ),
  ).not.toBe(firstSession);

  await page.goBack();
  await page
    .getByRole('button', { name: /Weekly flashcards ready/ })
    .press('Enter');
  await expect(page.getByText('Card 1 of 3')).toBeVisible();

  await page.goBack();
  await page
    .getByRole('button', { name: /Sunday review ready/ })
    .press('Enter');
  await expect(page.getByText('Character 1 of 3')).toBeVisible();

  await page.goBack();
  await page.getByRole('button', { name: /Saved report/ }).press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Weekly report' }),
  ).toBeVisible();
  await expect(page.getByRole('definition')).toHaveText(['1', '3', '3', '0']);
});
