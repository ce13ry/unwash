import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('downloads a saved learner report and retries a blocked account deletion after reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/scenarios');
  await page.getByRole('button', { name: /Weekly flashcards/ }).press('Enter');
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await page.getByRole('button', { name: 'Settings' }).press('Enter');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my data' }).press('Enter');
  const file = await download;
  expect(file.suggestedFilename()).toBe('unwash-data.json');
  const exported = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(exported).toMatchObject({
    schemaVersion: 1,
    weeklyReports: [{ report: { daysPracticed: 1, charactersLearned: 3 } }],
  });

  const charactersDownload = page.waitForEvent('download');
  await page
    .getByRole('button', { name: 'Download characters' })
    .press('Enter');
  const characters = await charactersDownload;
  expect(await readFile(await characters.path(), 'utf8')).toBe('上\n到\n车');
  expect(characters.suggestedFilename()).toBe('unwash-characters.txt');

  await page.getByText('Delete account', { exact: true }).press('Enter');
  const confirm = page.getByRole('button', {
    name: 'Permanently delete account',
  });
  await expect(confirm).toBeDisabled();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.locator('html').evaluate((element) => element.scrollWidth),
  ).toBe(320);
  await page.getByLabel('Type DELETE to confirm').fill('DELETE');
  await confirm.press('Enter');
  await expect(page.getByRole('alert')).toBeFocused();
  const pending = page.getByText(
    'Account access is blocked while deletion is pending.',
  );
  await expect(pending).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Download my data' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Download characters' }),
  ).toHaveCount(0);
  await page.reload();
  await expect(pending).toBeVisible();
  await page
    .getByRole('button', { name: 'Retry account deletion' })
    .press('Enter');
  await expect(
    page.getByRole('button', { name: 'Sign in fixture' }),
  ).toBeVisible();
});
