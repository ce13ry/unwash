import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('ordinary lesson completes from reviewed sentences and reopens as a read-only summary', async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 320, height: 900 });
  const authenticate = (route) => ({
    ...route.request().headers(),
    authorization: 'Bearer context',
  });
  await page.route('**/api/trpc/*', (route) =>
    route.continue({ headers: authenticate(route) }),
  );
  const audioRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('unwash-audio.ubcguessr.com'))
      audioRequests.push(request.url());
  });
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await page.getByRole('button', { name: 'Continue to Learn' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page
    .getByRole('button', { name: 'I Already Know This Character' })
    .click();
  await expect(
    page.getByText(
      'Marked as learned. A replacement was added to this lesson.',
    ),
  ).toBeVisible();
  for (let index = 0; index < 3; index += 1)
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Continue to Review' }).click();
  for (let pass = 0; pass < 15; pass += 1) {
    await page.getByRole('button', { name: /Tap to Reveal/ }).press('Enter');
    await page.getByRole('button', { name: 'Got it' }).press('Enter');
  }
  await page
    .getByRole('button', { name: 'Continue to Reading' })
    .press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Read', exact: true }),
  ).toBeFocused();
  const lines = page.locator('.context-sentences li');
  await expect(lines).toHaveCount(3);
  await expect(lines.filter({ hasText: '车门开了，请上车。' })).toHaveCount(1);
  // Every character can be marked, including one marked Already Know.
  const characters = await lines.evaluateAll((items) =>
    items.map((item) => ({
      text: item.textContent.replace(/[^\p{Script=Han}]/gu, ''),
      buttons: [...item.querySelectorAll('button')]
        .map((button) => button.textContent)
        .join(''),
    })),
  );
  for (const { text, buttons } of characters) expect(buttons).toBe(text);
  const trains = page.getByRole('button', { name: '车', exact: true });
  const trainCount = await trains.count();
  expect(trainCount).toBeGreaterThan(1);
  await trains.first().press('Enter');
  await expect(
    page.getByRole('button', { name: '车', exact: true, pressed: true }),
  ).toHaveCount(trainCount);
  await trains.last().press('Space');
  await expect(
    page.getByRole('button', { name: '车', exact: true, pressed: true }),
  ).toHaveCount(0);
  await trains.first().click();
  await page.reload();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(trains).toHaveCount(trainCount);
  await expect(
    page.getByRole('button', { name: '车', exact: true, pressed: true }),
  ).toHaveCount(0);
  await trains.first().press('Enter');
  await page
    .getByRole('button', { name: '了', exact: true })
    .first()
    .press('Enter');
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(audioRequests).toEqual([]);
  const session = await page.locator('.lesson-session').boundingBox();
  const finishBox = await page
    .getByRole('button', { name: 'Finish', exact: true })
    .boundingBox();
  expect(finishBox.width).toBeCloseTo(session.width, 0);
  expect(finishBox.y + finishBox.height).toBeCloseTo(
    page.viewportSize().height - 16,
    0,
  );
  await page.screenshot({ path: info.outputPath('context-reading.png') });

  const attempts = [];
  await page.route(
    '**/api/trpc/lesson.completeContextReading',
    async (route) => {
      attempts.push(route.request().postDataJSON());
      const response = await route.fetch({ headers: authenticate(route) });
      expect(response.ok()).toBe(true);
      if (attempts.length === 1) return route.abort();
      return route.fulfill({ response });
    },
  );
  const finish = page.getByRole('button', { name: 'Finish', exact: true });
  await finish.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'Lesson progress could not be saved. Try again.',
  );
  await finish.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Lesson complete' }),
  ).toBeFocused();
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(attempts[0].unknown).toEqual(['han-4e86', 'han-8eca']);
  const summary = page.getByRole('list', { name: 'Characters covered' });
  await expect(summary.getByRole('listitem')).toHaveCount(6);
  await expect(summary.getByText('Already known')).toHaveCount(1);
  await expect(summary.getByText('Back in To-Learn')).toHaveCount(1);
  await expect(summary.getByText('chē', { exact: true })).toBeVisible();
  const list = await summary.boundingBox();
  const returnHome = await page
    .getByRole('button', { name: 'Return Home' })
    .boundingBox();
  expect(returnHome.x).toBeCloseTo(list.x, 0);
  expect(returnHome.width).toBeCloseTo(list.width, 0);
  expect(returnHome.y + returnHome.height).toBeCloseTo(
    page.viewportSize().height - 16,
    0,
  );
  await page.screenshot({ path: info.outputPath('ordinary-summary.png') });
  await page.getByRole('button', { name: 'Return Home' }).press('Enter');
  await expect(page.getByText('Completed', { exact: true })).toBeVisible();
  await expect(page.getByText(/Next lesson unlocks in/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume Lesson' })).toHaveCount(
    0,
  );
  await page
    .getByRole('button', { name: 'View lesson summary' })
    .press('Enter');
  await expect(summary.getByRole('listitem')).toHaveCount(6);
  await expect(finish).toHaveCount(0);
});
