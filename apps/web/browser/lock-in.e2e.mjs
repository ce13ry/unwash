import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fileURLToPath, URL } from 'node:url';

const audioKey =
  'df08b447c5aabd065570a0f84266b9701d2f27000fc2482c78228344e06aa5f6';
const audioURL =
  'https://unwash-audio.ubcguessr.com/pronunciation/sha256/' +
  audioKey +
  '.mp3';
const audioPath = fileURLToPath(
  new URL(
    '../../../curriculum/media/pronunciation/sha256/' + audioKey + '.mp3',
    import.meta.url,
  ),
);

const front = (page) => page.getByRole('button', { name: /Tap to Reveal/ });
const reading = (page) =>
  page.getByRole('button', { name: 'Continue to Reading' });

async function resume(page) {
  await page.goto('/home');
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
}

async function start(page, subject, count) {
  await page.route('**/api/trpc/*', (route) =>
    route.continue({
      headers: {
        ...route.request().headers(),
        authorization: 'Bearer ' + subject,
      },
    }),
  );
  await page.goto('/home');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await page.getByRole('button', { name: 'Continue to Learn' }).click();
  if (subject === 'review-five') {
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page
      .getByRole('button', { name: 'I Already Know This Character' })
      .click();
    await expect(
      page.getByText(
        'Marked as learned. A replacement was added to this lesson.',
      ),
    ).toBeVisible();
  }
  const next = page.getByRole('button', { name: 'Next', exact: true });
  for (
    let index = subject === 'review-five' ? 1 : 0;
    index < count - 1;
    index += 1
  )
    await next.click();
  await page.getByRole('button', { name: 'Continue to Review' }).click();
  await expect(
    page.getByRole('heading', { name: 'Review', exact: true }),
  ).toBeFocused();
}

async function revealAndRate(page, rating = 'Got it') {
  await front(page).press('Enter');
  await page.getByRole('button', { name: rating, exact: true }).press('Enter');
}

test('five cards reveal on demand, restart, and checkpoint once after three passes', async ({
  page,
}, info) => {
  // Keep lesson order so that each step can name its card.
  await page.addInitScript(() => {
    globalThis.Math.random = () => 0.999;
  });
  await page.setViewportSize({ width: 320, height: 900 });
  const media = [];
  const checkpointCommands = [];
  await page.route('https://unwash-audio.ubcguessr.com/**', (route) => {
    media.push(route.request().url());
    return route.fulfill({ contentType: 'audio/mpeg', path: audioPath });
  });
  await start(page, 'review-five', 5);
  await expect(front(page)).toHaveAccessibleName(/车.*Tap to Reveal/);
  await expect(
    page.getByRole('button', { name: 'Play pronunciation' }),
  ).toHaveCount(0);
  await expect(page.getByText('vehicle', { exact: true })).toHaveCount(0);
  await expect(reading(page)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const grid = await front(page).locator('.design-grid').boundingBox();
  expect(grid.width).toBeGreaterThanOrEqual(160);
  expect(grid.height).toBeCloseTo(grid.width);
  await page
    .locator('.lesson-session')
    .screenshot({ path: info.outputPath('five-card-front.png') });

  const box = (selector) => page.locator(selector).boundingBox();
  const frontSize = [await box('.review-card'), await box('.design-grid')];
  await front(page).press('Enter');
  await expect(page.getByRole('group', { name: 'vehicle' })).toBeFocused();
  expect([await box('.review-card'), await box('.design-grid')]).toEqual(
    frontSize,
  );
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBe(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(media).toEqual([]);
  await page.keyboard.press('Tab');
  const play = page.getByRole('button', { name: 'Play pronunciation' });
  await expect(play).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => media[0]).toBe(audioURL);
  await expect(play).toBeEnabled();
  await page.getByRole('button', { name: 'Missed' }).press('Enter');
  await expect(front(page)).toBeFocused();
  await expect(front(page)).toHaveAccessibleName(/了.*Tap to Reveal/);
  await expect(page.getByRole('progressbar')).toHaveAttribute(
    'aria-valuetext',
    '0 of 15 correct passes',
  );

  await page.reload();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
  await expect(front(page)).toHaveAccessibleName(/车.*Tap to Reveal/);
  await revealAndRate(page);
  await expect(page.getByRole('progressbar')).toHaveAttribute(
    'aria-valuetext',
    '1 of 15 correct passes',
  );
  page.once('dialog', async (dialog) => {
    expect(dialog.message()).toContain('restart Review');
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await resume(page);
  await expect(front(page)).toHaveAccessibleName(/车.*Tap to Reveal/);
  await expect(page.getByRole('progressbar')).toHaveAttribute(
    'aria-valuetext',
    '0 of 15 correct passes',
  );

  await page.route('**/api/trpc/lesson.moveCheckpoint', async (route) => {
    const input = route.request().postDataJSON();
    const response = await route.fetch({
      headers: {
        ...route.request().headers(),
        authorization: 'Bearer review-five',
      },
    });
    expect(response.ok()).toBe(true);
    if (input.action === 'complete_review') {
      checkpointCommands.push(input);
      if (checkpointCommands.length === 1) return route.abort();
    }
    return route.fulfill({ response });
  });

  for (let turn = 0; turn < 15; turn += 1) {
    await expect(front(page)).not.toHaveAccessibleName(/到.*Tap to Reveal/);
    await expect(reading(page)).toHaveCount(0);
    await revealAndRate(page);
  }
  expect(checkpointCommands).toEqual([]);
  await expect(reading(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'Lesson progress could not be saved. Try again.',
  );
  await reading(page).press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Read', exact: true }),
  ).toBeFocused();
  expect(checkpointCommands).toHaveLength(2);
  expect(checkpointCommands[1]).toEqual(checkpointCommands[0]);
  expect(Object.keys(checkpointCommands[0]).sort()).toEqual([
    'action',
    'lessonId',
    'operationId',
    'revision',
  ]);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(front(page)).toHaveAccessibleName(/车.*Tap to Reveal/);
});

test('ten cards appear once per round in a changing order', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await start(page, 'review-ten', 10);
  const seen = [];
  for (let round = 0; round < 3; round += 1) {
    for (let index = 0; index < 10; index += 1) {
      const glyph = await front(page).locator('.design-han').textContent();
      expect(glyph).not.toBe(seen.at(-1));
      seen.push(glyph);
      await front(page).press('Enter');
      if (glyph === '车' && round === 0) {
        await expect(
          page.locator('.study-reading [lang="zh-Bopo"]'),
        ).toHaveText('ㄔㄜ');
        await page.getByRole('group', { name: 'vehicle' }).blur();
        await page
          .locator('.lesson-session')
          .screenshot({ path: info.outputPath('ten-card-revealed.png') });
      }
      await page.getByRole('button', { name: 'Got it' }).press('Enter');
    }
  }
  const rounds = [0, 10, 20].map((start) => seen.slice(start, start + 10));
  for (const round of rounds) expect(new Set(round).size).toBe(10);
  expect(new Set(rounds.map((round) => round.join(''))).size).toBe(3);
  await expect(page.getByText('All characters cleared.')).toBeVisible();
  const session = await page.locator('.lesson-session').boundingBox();
  const next = await reading(page).boundingBox();
  expect(next.width).toBeCloseTo(session.width, 0);
  expect(next.y + next.height).toBeCloseTo(page.viewportSize().height - 16, 0);
  await page.screenshot({ path: test.info().outputPath('review-cleared.png') });
  await reading(page).click();
  await expect(
    page.getByRole('heading', { name: 'Read', exact: true }),
  ).toBeFocused();
});
