import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { acceptDialog, cancelDialog } from './confirm-dialog.mjs';

test('library filters, audio, endless practice and send back work from Home', async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 320, height: 900 });
  const requests = [];
  const sends = [];
  const headers = (route) => ({
    ...route.request().headers(),
    authorization: 'Bearer library',
  });
  await page.route('**/api/trpc/*', (route) => {
    requests.push(new globalThis.URL(route.request().url()).pathname);
    return route.continue({ headers: headers(route) });
  });
  await page.route('**/api/trpc/library.sendBackToLearn', async (route) => {
    sends.push(route.request().postDataJSON());
    const response = await route.fetch({ headers: headers(route) });
    expect(response.ok()).toBe(true);
    return sends.length === 1 ? route.abort() : route.fulfill({ response });
  });
  const audio = [];
  await page.route('https://unwash-audio.ubcguessr.com/**', (route) => {
    audio.push(route.request().url());
    return route.abort();
  });
  const noViolations = async () => {
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth,
      ),
    ).toBe(320);
  };
  const rows = page.locator('.library-list > li');

  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'All Flashcards' }).press('Enter');
  await expect(
    page.getByRole('heading', { name: 'All Flashcards' }),
  ).toBeFocused();
  await expect(page.getByText('62 characters', { exact: true })).toBeVisible();
  await expect(rows).toHaveCount(50);
  await noViolations();
  await page.screenshot({ path: info.outputPath('library.png') });
  await page.getByRole('button', { name: 'Show more' }).press('Enter');
  await expect(rows).toHaveCount(62);
  await expect(rows.nth(50).getByRole('button').first()).toBeFocused();
  await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  const glyphs = await rows
    .locator('.library-character .design-han')
    .allTextContents();
  expect(new Set(glyphs).size).toBe(62);

  // Home and the title stay at the top of the screen, above the scrolled list.
  await rows.last().scrollIntoViewIfNeeded();
  await expect(
    page.getByRole('heading', { name: 'All Flashcards' }),
  ).toBeInViewport({ ratio: 1 });
  const homeButton = page.getByRole('button', { name: 'Back to Home' });
  await expect(homeButton).toBeInViewport({ ratio: 1 });
  await homeButton.click({ trial: true });
  expect((await homeButton.boundingBox()).y).toBeLessThan(20);
  await page.screenshot({ path: info.outputPath('library-scrolled.png') });

  await page.getByLabel('Pronunciation starts with').fill('che');
  await expect(rows.filter({ hasText: '车' }).first()).toBeVisible();
  await expect.poll(() => rows.count()).toBeLessThan(10);
  expect(audio).toEqual([]);
  await rows
    .filter({ hasText: '车' })
    .first()
    .getByRole('button')
    .first()
    .press('Enter');
  await expect.poll(() => audio.length).toBe(1);
  await page.getByLabel('Pronunciation starts with').fill('');
  await expect(rows).toHaveCount(50);

  await page.route(
    '**/api/trpc/library.listCharacters*',
    (route) => route.abort(),
    { times: 1 },
  );
  await page.getByLabel('Sort by').selectOption('level');
  await expect(page.getByRole('alert')).toHaveText(
    'The library could not load.',
  );
  await expect(rows).toHaveCount(0);
  await page.getByRole('button', { name: 'Try loading again' }).press('Enter');
  await expect(rows).toHaveCount(50);
  await expect(page.getByLabel('Sort by')).toHaveValue('level');

  const practice = page.getByRole('button', {
    name: 'Practice all characters',
  });
  requests.length = 0;
  await practice.press('Enter');
  const reveal = page.getByRole('button', { name: /Tap to Reveal/ });
  const glyph = page.locator('.review-card .design-han');
  await expect(reveal).toBeVisible();
  const seen = [];
  for (let card = 0; card < 62; card += 1) {
    seen.push(await glyph.textContent());
    await reveal.press('Enter');
    if (card === 0) await noViolations();
    await page.getByRole('button', { name: 'Next character' }).press('Enter');
    await expect(reveal).toBeFocused();
  }
  expect(new Set(seen).size).toBe(62);
  const current = await glyph.textContent();
  expect(current).not.toBe(seen.at(-1));
  expect(requests).toEqual(['/api/trpc/practice.getAllDeck']);

  await reveal.press('Enter');
  const sendBack = page.getByRole('button', { name: 'Send back to To-Learn' });
  await sendBack.press('Enter');
  await cancelDialog(page);
  expect(sends).toEqual([]);
  await sendBack.press('Enter');
  await acceptDialog(page);
  await expect(page.getByRole('alert')).toContainText('could not be sent back');
  await sendBack.press('Enter');
  await acceptDialog(page);
  await expect(page.getByText(current + ' is back in To-Learn.')).toBeVisible();
  expect(sends).toHaveLength(2);
  expect(sends[1]).toEqual(sends[0]);

  await page.getByRole('button', { name: 'Back to library' }).press('Enter');
  await expect(page.getByText('61 characters', { exact: true })).toBeVisible();
  const first = rows.first();
  const next = await first.locator('.design-han').first().textContent();
  await first.getByRole('button', { name: /^Send/ }).press('Enter');
  await acceptDialog(page);
  await expect(page.getByText('60 characters', { exact: true })).toBeFocused();
  await expect(page.getByText(next + ' is back in To-Learn.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeFocused();
});
