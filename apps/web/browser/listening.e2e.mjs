import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import process from 'node:process';

test.skip(!process.env.UNWASH_HSK_AUDIO, 'Needs the local recordings.');

test('approves, rejects, undoes and keeps listening decisions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/scenarios');
  await page.getByRole('link', { name: /review the HSK 1–6/ }).click();
  const button = (name) => page.getByRole('button', { name });
  const count = page.locator('#count');
  const pinyin = page.locator('#pinyin');
  await expect(count).toHaveText(/^\d+ of \d+ recordings reviewed at HSK 2$/);
  // Clips approved earlier for the same use already count.
  const start = parseInt(await count.textContent(), 10);
  const reviewed = (more) => new RegExp(`^${start + more} of`);
  const first = await pinyin.textContent();
  await expect(button(/^Approve/)).toBeDisabled();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await button(/^Play/).click();
  await expect(button(/^Approve/)).toBeEnabled();
  await button(/^Approve/).click();
  await expect(page.getByRole('alert')).toHaveText(/reviewer alias/);
  await page.getByLabel('Reviewer').fill('test-listener');
  await button(/^Approve/).click();
  await expect(count).toHaveText(reviewed(1));
  await expect(pinyin).not.toHaveText(first);

  // The next recording plays by itself after a decision.
  const second = await pinyin.textContent();
  await expect(button(/^Reject/)).toBeEnabled();
  await pinyin.press('r');
  await button('Wrong tone').click();
  await expect(count).toHaveText(reviewed(2));
  await button('Previous').click();
  await expect(pinyin).toHaveText(second);
  await expect(page.locator('#state')).toHaveText(/^Rejected/);
  await button('Undo decision').click();
  await expect(count).toHaveText(reviewed(1));
  expect(
    await page.locator('html').evaluate((element) => element.scrollWidth),
  ).toBe(320);

  await page.reload();
  await expect(count).toHaveText(reviewed(1));
  await expect(pinyin).toHaveText(second);
});
