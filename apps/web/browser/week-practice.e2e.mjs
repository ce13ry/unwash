import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { acceptDialog } from './confirm-dialog.mjs';

test('the week’s flashcards open after the lesson, repeat, and save in batches', async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 320, height: 900 });
  const headers = (route) => ({
    ...route.request().headers(),
    authorization: 'Bearer practice',
  });
  const requests = [];
  const passes = [];
  await page.route('**/api/trpc/*', (route) => {
    requests.push(route.request().url().split('/').at(-1));
    return route.continue({ headers: headers(route) });
  });
  await page.route('**/api/trpc/practice.recordPass', async (route) => {
    requests.push('practice.recordPass');
    passes.push(route.request().postDataJSON());
    const response = await route.fetch({ headers: headers(route) });
    expect(response.ok()).toBe(true);
    // The server saved the first pass, but its reply is lost.
    return passes.length === 1 ? route.abort() : route.fulfill({ response });
  });
  const practice = page.getByRole('button', { name: 'This Week’s Flashcards' });
  const reveal = page.getByRole('button', { name: /Tap to Reveal/ });
  const noViolations = async () =>
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await practice.press('Enter');
  await expect(page.getByText('Finish today’s lesson first')).toBeVisible();
  await noViolations();
  await page
    .locator('.lesson-session')
    .screenshot({ path: info.outputPath('lesson-first.png') });
  await page.getByRole('button', { name: 'Go to Today’s Lesson' }).click();

  await page.getByRole('button', { name: 'Continue to Learn' }).click();
  for (let card = 0; card < 4; card += 1)
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Continue to Review' }).click();
  for (let pass = 0; pass < 15; pass += 1) {
    await reveal.press('Enter');
    await page.getByRole('button', { name: 'Got it' }).press('Enter');
  }
  await page.getByRole('button', { name: 'Continue to Reading' }).click();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Return Home' }).click();

  await expect(practice).toBeEnabled();
  requests.length = 0;
  await practice.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'This Week’s Flashcards' }),
  ).toBeFocused();
  await expect(page.getByText('Card 1 of 5')).toBeVisible();
  await noViolations();
  await page
    .locator('.lesson-session')
    .screenshot({ path: info.outputPath('week-front.png') });
  for (let card = 1; card <= 5; card += 1) {
    await expect(page.getByText(`Card ${card} of 5`)).toBeVisible();
    if (card > 1) await expect(reveal).toBeFocused();
    await reveal.press('Enter');
    await expect(page.getByRole('group')).toBeFocused();
    if (card === 1) {
      await noViolations();
      expect(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth,
        ),
      ).toBe(320);
      await page
        .locator('.lesson-session')
        .screenshot({ path: info.outputPath('week-revealed.png') });
    }
    await page
      .getByRole('button', { name: card % 2 ? 'Missed' : 'Got it' })
      .press('Enter');
  }

  await expect(page.getByRole('alert')).toHaveText(
    'Your answers could not be saved.',
  );
  const again = page.getByRole('button', { name: 'Try Again' });
  await expect(again).toBeFocused();
  await noViolations();
  await page.getByRole('button', { name: 'Save again' }).press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect.poll(() => passes.length).toBe(2);
  expect(passes[1]).toEqual(passes[0]);
  expect(passes[0].attempts.map(({ result }) => result)).toEqual([
    'missed',
    'got_it',
    'missed',
    'got_it',
    'missed',
  ]);
  expect(
    new Set(passes[0].attempts.map(({ characterId }) => characterId)).size,
  ).toBe(5);

  await again.press('Enter');
  await expect(page.getByText('Card 1 of 5')).toBeVisible();
  await expect(reveal).toBeFocused();
  for (let card = 0; card < 2; card += 1) {
    await reveal.press('Enter');
    await page.getByRole('button', { name: 'Got it' }).press('Enter');
  }
  await page.getByRole('button', { name: 'Back to Home' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeFocused();
  await expect(page.getByText('Completed', { exact: true })).toBeVisible();
  await expect.poll(() => passes.length).toBe(3);
  expect(passes[2].attempts.map(({ result }) => result)).toEqual([
    'got_it',
    'got_it',
  ]);
  expect(requests.filter((name) => name.startsWith('practice.'))).toEqual([
    'practice.getWeekDeck',
    'practice.recordPass',
    'practice.recordPass',
    'practice.recordPass',
  ]);

  // Every pass is shuffled, so misses are counted per character. Missing each
  // card asks once one of them reaches its third miss across both visits.
  const before = passes.length;
  await practice.press('Enter');
  const prompt = page.getByRole('heading', { name: /keeps slipping away/ });
  for (let card = 0; card < 15 && !(await prompt.isVisible()); card += 1) {
    if (await again.isVisible()) await again.press('Enter');
    await reveal.press('Enter');
    await page.getByRole('button', { name: 'Missed' }).press('Enter');
    await expect(prompt.or(again).or(reveal)).toBeVisible();
  }
  await expect(prompt).toBeFocused();
  await noViolations();
  await page
    .locator('.lesson-session')
    .screenshot({ path: info.outputPath('difficulty-prompt.png') });
  await page
    .getByRole('button', { name: 'Send back to To-Learn' })
    .press('Enter');
  await acceptDialog(page);
  await expect(prompt).toHaveCount(0);
  await expect(again.or(reveal)).toBeFocused();
  const decided = passes.at(-1).attempts.at(-1);
  expect(decided).toMatchObject({ result: 'missed', decision: 'send_back' });
  const results = [...passes.slice(1, 3), ...passes.slice(before)]
    .flatMap(({ attempts }) => attempts)
    .filter(({ characterId }) => characterId === decided.characterId)
    .map(({ result }) => result);
  expect(results.filter((result) => result === 'missed')).toHaveLength(3);
});
