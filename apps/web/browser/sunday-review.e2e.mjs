import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { acceptDialog, cancelDialog } from './confirm-dialog.mjs';

async function signIn(page, subject, onComplete) {
  await page.setViewportSize({ width: 320, height: 900 });
  const headers = (route) => ({
    ...route.request().headers(),
    authorization: 'Bearer ' + subject,
  });
  await page.route('**/api/trpc/*', (route) =>
    route.continue({ headers: headers(route) }),
  );
  if (onComplete)
    await page.route('**/api/trpc/weekly.completeReview', async (route) =>
      onComplete(route, await route.fetch({ headers: headers(route) })),
    );
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await expect(
    page.getByRole('heading', { name: 'Sunday Review' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Start', exact: true }),
  ).toHaveCount(0);
}

async function check(page) {
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
}

test('Sunday reviews the week once and keeps its report', async ({
  page,
}, info) => {
  const saves = [];
  await signIn(page, 'sunday', (route, response) => {
    expect(response.ok()).toBe(true);
    saves.push(route.request().postDataJSON());
    // The server saved the report, but the first reply is lost.
    return saves.length === 1 ? route.abort() : route.fulfill({ response });
  });
  await page.getByRole('button', { name: 'Start review' }).press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Sunday Review' }),
  ).toBeFocused();
  const reveal = page.getByRole('button', { name: 'Reveal' });
  const sendBack = page.getByRole('button', { name: 'Send back to To-Learn' });
  const finish = page.getByRole('button', { name: 'See weekly report' });
  for (let card = 1; card <= 3; card += 1) {
    await expect(page.getByText(`Character ${card} of 3`)).toBeVisible();
    if (card > 1) await expect(reveal).toBeFocused();
    const size = () => page.locator('.lesson-session').boundingBox();
    const front = await size();
    await reveal.press('Enter');
    expect(await size()).toEqual(front);
    await expect(
      page.getByRole('button', { name: /Missed|Got it/ }),
    ).toHaveCount(0);
    if (card === 1) {
      await sendBack.press('Enter');
      await cancelDialog(page);
      await expect(sendBack).toBeVisible();
      await sendBack.press('Enter');
      await acceptDialog(page);
      await expect(
        page.getByRole('button', { name: 'Will be sent back · Undo' }),
      ).toBeFocused();
      expect(await size()).toEqual(front);
      await check(page);
      await page
        .locator('.lesson-session')
        .screenshot({ path: info.outputPath('sunday-card.png') });
    }
    if (card < 3)
      await page.getByRole('button', { name: 'Next character' }).press('Enter');
  }
  await finish.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'Your review could not be saved. Try again.',
  );
  await finish.press('Enter');
  const report = page.getByRole('heading', { name: 'Weekly report' });
  await expect(report).toBeFocused();
  expect(saves[1]).toEqual(saves[0]);
  expect(saves[0].sendBack).toHaveLength(1);
  const numbers = ['1', '3', '3', '1'];
  await expect(page.getByRole('definition')).toHaveText(numbers);
  await check(page);
  await page
    .locator('.lesson-session')
    .screenshot({ path: info.outputPath('weekly-report.png') });

  await page.getByRole('button', { name: 'Return Home' }).press('Enter');
  await page
    .getByRole('button', { name: 'This Week’s Flashcards' })
    .press('Enter');
  await expect(page.getByText('Card 1 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await page.getByRole('button', { name: 'View weekly report' }).press('Enter');
  await expect(report).toBeFocused();
  await expect(page.getByRole('definition')).toHaveText(numbers);
  expect(saves).toHaveLength(2);
});

test('an empty Sunday points to All Flashcards', async ({ page }, info) => {
  await signIn(page, 'sunday-empty');
  await page.getByRole('button', { name: 'Start review' }).press('Enter');
  await expect(
    page.getByText(/No characters were learned this week/),
  ).toBeVisible();
  await expect(page.getByRole('definition')).toHaveCount(0);
  await check(page);
  await page
    .locator('.lesson-session')
    .screenshot({ path: info.outputPath('sunday-empty.png') });
  const goToAll = page.getByRole('button', { name: 'Go to All Flashcards' });
  await page.setViewportSize({ width: 393, height: 852 });
  const { bottom, height } = await goToAll.evaluate((element) => ({
    bottom: element.getBoundingClientRect().bottom,
    height: globalThis.innerHeight,
  }));
  expect(height - bottom).toBeGreaterThanOrEqual(0);
  expect(height - bottom).toBeLessThanOrEqual(24);
  await page.screenshot({ path: info.outputPath('sunday-empty-phone.png') });
  await goToAll.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'All Flashcards' }),
  ).toBeFocused();
});
