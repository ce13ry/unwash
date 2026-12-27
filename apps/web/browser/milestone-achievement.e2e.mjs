import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('earned lesson requires Continue and presents the achievement once after a lost reply', async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const OriginalAudio = globalThis.AudioContext;
    globalThis.achievementAudioStarts = 0;
    globalThis.AudioContext = class extends OriginalAudio {
      constructor() {
        super();
        globalThis.achievementAudioStarts += 1;
      }
    };
  });
  const headers = (route) => ({
    ...route.request().headers(),
    authorization: 'Bearer achievement',
  });
  await page.route('**/api/trpc/*', (route) =>
    route.continue({ headers: headers(route) }),
  );
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await page.getByRole('button', { name: 'Continue to Learn' }).click();
  for (let card = 0; card < 4; card += 1)
    await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Continue to Review' }).click();
  for (let pass = 0; pass < 15; pass += 1) {
    await page.getByRole('button', { name: /Tap to Reveal/ }).press('Enter');
    await page.getByRole('button', { name: 'Got it' }).press('Enter');
  }
  await page.getByRole('button', { name: 'Continue to Reading' }).click();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Lesson complete' }),
  ).toBeFocused();
  await expect(page.getByRole('button', { name: 'Return Home' })).toHaveCount(
    0,
  );

  await page.reload();
  await page
    .getByRole('button', { name: 'Continue lesson', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Lesson complete' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Milestone reached' }),
  ).toHaveCount(0);
  await page
    .locator('.lesson-session')
    .screenshot({ path: info.outputPath('milestone-summary.png') });

  const claims = [];
  await page.route('**/api/trpc/lesson.claimAchievement', async (route) => {
    claims.push(route.request().postDataJSON());
    const response = await route.fetch({ headers: headers(route) });
    expect(response.ok()).toBe(true);
    if (claims.length === 1) return route.abort();
    return route.fulfill({ response });
  });
  await page
    .getByRole('button', { name: 'Continue', exact: true })
    .press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'The milestone could not open. Try again.',
  );
  await page.reload();
  await page.getByRole('button', { name: 'View lesson summary' }).click();
  await expect(page.getByRole('button', { name: 'Return Home' })).toHaveCount(
    0,
  );
  await page
    .getByRole('button', { name: 'Continue', exact: true })
    .press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Milestone reached' }),
  ).toBeFocused();
  expect(claims).toHaveLength(2);
  expect(claims[1]).toEqual(claims[0]);
  await expect(
    page.getByRole('heading', {
      name: 'Read transit signs and short travel directions.',
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'Use a written direction to board, exit or find a transit stop.',
    ),
  ).toBeVisible();
  await expect(page.locator('.milestone-ability')).toHaveCSS(
    'animation-name',
    'none',
  );
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => globalThis.achievementAudioStarts)).toBe(0);
  await page
    .locator('.milestone-achievement')
    .screenshot({ path: info.outputPath('transit-achievement.png') });
  const sound = page.getByRole('button', { name: 'Play celebration sound' });
  await sound.press('Enter');
  await expect(sound).toBeDisabled();
  expect(await page.evaluate(() => globalThis.achievementAudioStarts)).toBe(1);
  await page.getByRole('button', { name: 'Return Home' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'View lesson summary' }).click();
  await expect(page.getByRole('button', { name: 'Return Home' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Continue', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Milestone reached' }),
  ).toHaveCount(0);
  expect(claims).toHaveLength(2);

  await page.getByRole('button', { name: 'Return Home' }).click();
  const finished = page.getByRole('button', { name: 'Finished milestones' });
  await finished.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Finished milestones' }),
  ).toBeFocused();
  await expect(
    page.getByRole('heading', {
      name: 'Read transit signs and short travel directions.',
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Return Home' }).click();
  await expect(finished).toBeFocused();
});
