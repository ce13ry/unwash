import { expect } from '@playwright/test';

async function answer(page, button, text) {
  const dialog = page.getByRole('alertdialog');
  if (text) await expect(dialog).toContainText(text);
  await dialog.getByRole('button').nth(button).press('Enter');
  await expect(dialog).toHaveCount(0);
}

export const acceptDialog = (page, text) => answer(page, 0, text);
export const cancelDialog = (page, text) => answer(page, 1, text);
