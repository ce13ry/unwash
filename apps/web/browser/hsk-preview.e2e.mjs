import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';

const hsk2 = new Set(
  JSON.parse(
    readFileSync(
      new URL(
        '../../../curriculum/releases/mandarin-simplified/hsk-1-6-v1/characters.json',
        import.meta.url,
      ),
      'utf8',
    ),
  )
    .filter(({ level }) => level === 'hsk-2')
    .map(({ glyph }) => glyph),
);
// The stored release has every sentence and recording.
const stored = !process.env.UNWASH_HSK_INVENTORY;
const hasSentences = stored || Boolean(process.env.UNWASH_HSK_SENTENCES);
const hasAudio = stored || Boolean(process.env.UNWASH_HSK_AUDIO);

test.use({ viewport: { width: 320, height: 800 }, timezoneId: 'UTC' });

async function openPlacement(page) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  await page.goto('/scenarios');
  await page.getByRole('button', { name: /^Explore HSK 1–6/ }).click();
  await page.getByRole('radio', { name: /Simplified Mandarin/ }).check();
  await button('Continue').click();
  await page.getByRole('radio', { name: /Pinyin/ }).check();
  await button('Continue').click();
  await button('Start placement').click();
  await expect(
    page.getByRole('heading', {
      name: /best estimate of your Chinese reading level/,
    }),
  ).toBeFocused();
}

// Every scenario has the same answers, so wait for its question before choosing.
async function answerScenario(page, question, answer) {
  await expect(page.getByRole('heading', { name: question })).toBeFocused();
  await page.getByRole('radio', { name: answer, exact: true }).check();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
}

async function checkCharacters(page, level, unknown = ['', '', '']) {
  for (const glyphs of unknown) {
    await expect(
      page.getByText(`HSK ${level} · Character check`),
    ).toBeVisible();
    const before = await page.locator('.diagnosis-sentence').textContent();
    for (const glyph of glyphs)
      await page
        .getByRole('checkbox', { name: 'Unknown character ' + glyph })
        .check();
    await page
      .getByRole('button', {
        name: glyphs ? 'Continue' : 'I recognize all characters',
        exact: true,
      })
      .click();
    await expect(
      page.locator('.diagnosis-sentence').filter({ hasText: before }),
    ).toHaveCount(0);
  }
}

test('starts with HSK 5 situations and moves up to HSK 6 after the character checks', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const heading = (name) => page.getByRole('heading', { name, exact: true });
  await openPlacement(page);
  await expect(page.getByRole('radio')).toHaveCount(7);
  await page.getByRole('radio', { name: 'HSK 5', exact: true }).check();
  await button('Continue').click();
  await expect(page.getByText('HSK 5 · Everyday reading')).toBeVisible();
  await answerScenario(page, /customer reviews/, 'Yes, comfortably');
  await page.reload();
  await answerScenario(page, /announcement from your bank/, 'Yes, comfortably');
  await checkCharacters(page, 5);
  expect(
    await page.locator('html').evaluate((element) => element.scrollWidth),
  ).toBe(320);
  await checkCharacters(page, 6);
  await expect(heading('Recommended start: HSK 6')).toBeFocused();
  await button('Confirm starting level').click();
  await expect(page.getByLabel('Target level').getByRole('option')).toHaveText([
    'Choose a target level',
    'HSK 6',
  ]);
  await page.getByLabel('Target level').selectOption({ label: 'HSK 6' });
  await page.getByLabel('New characters per day').selectOption('5');
  await button('Continue to milestones').click();
  await button('Save learning plan').click();
  await button('Confirm and finish setup').click();
  await expect(
    page.getByText('HSK 6 to HSK 6 · 5 new characters per day'),
  ).toBeVisible();
  await expect(
    page.getByRole('progressbar', { name: 'Characters learned' }),
  ).toHaveAttribute('aria-valuetext', '0 / 413 characters learned');
  await button('Start').click();
  await button('Continue to Learn').click();
  for (const [index, glyph] of [
    // Sentences decide which of the goal's characters come together.
    ...(hasSentences ? '爆犯撤毒夺' : '爆撤毒夺犯'),
  ].entries()) {
    const card = page.locator('.learn-card');
    await expect(card.locator('.design-han').first()).toHaveText(glyph);
    await expect(
      card.locator('.learn-words .design-han').first(),
    ).toContainText(glyph);
    if (index < 4) await button('Next').click();
  }
  expect(
    await page.locator('html').evaluate((element) => element.scrollWidth),
  ).toBe(320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await button('Continue to Review').click();
  for (let index = 0; index < 15; index += 1) {
    await page.getByRole('button', { name: /Tap to Reveal/ }).click();
    await button('Got it').click();
  }
  await button('Continue to Reading').click();
  if (!hasSentences)
    await expect(
      page.getByText('Read the practice words and characters.'),
    ).toBeVisible();
  await expect(page.locator('.context-sentences > li')).toHaveCount(3);
  await button('Finish').click();
  await expect(heading('Lesson complete')).toBeFocused();
  await button('Return Home').click();
  await page.reload();
  await expect(
    page.getByRole('progressbar', { name: 'Characters learned' }),
  ).toHaveAttribute('aria-valuetext', '5 / 413 characters learned');
});

test('probes an unknown level and discards stale answers when the estimate changes', async ({
  page,
}) => {
  const button = (name) => page.getByRole('button', { name, exact: true });
  await openPlacement(page);
  await page.getByRole('radio', { name: /I don.t know/ }).check();
  await button('Continue').click();
  await expect(page.getByText('HSK 3 · Everyday reading')).toBeVisible();
  await answerScenario(page, /group chat/, 'Yes, comfortably');
  await answerScenario(page, /delivery driver/, 'Some of it');
  await expect(page.getByText('HSK 5 · Everyday reading')).toBeVisible();
  for (let index = 0; index < 3; index += 1)
    await button('Previous question').click();
  await page.getByRole('radio', { name: 'HSK 5', exact: true }).check();
  await button('Continue').click();
  await answerScenario(page, /customer reviews/, 'Not yet');
  await answerScenario(page, /announcement from your bank/, 'Not yet');
  await checkCharacters(page, 4);
  await checkCharacters(page, 5, ['', '卧宽齐靠损', '']);
  await expect(
    page.getByRole('heading', { name: 'Recommended start: HSK 4' }),
  ).toBeFocused();
});

test('places a learner who does not know their level through the lower boundary', async ({
  page,
}) => {
  const button = (name) => page.getByRole('button', { name, exact: true });
  await openPlacement(page);
  await page.getByRole('radio', { name: /I don.t know/ }).check();
  await button('Continue').click();
  await answerScenario(page, /group chat/, 'Not yet');
  await answerScenario(page, /delivery driver/, 'Not yet');
  await expect(page.getByText('HSK 1 · Everyday reading')).toBeVisible();
  await answerScenario(page, /family text/, 'Yes, comfortably');
  await answerScenario(page, /shop door/, 'Yes, comfortably');
  await checkCharacters(page, 1);
  await checkCharacters(page, 2, ['', '准备从场旅', '']);
  await expect(
    page.getByRole('heading', { name: 'Recommended start: HSK 1' }),
  ).toBeFocused();
  await button('Confirm starting level').click();
  await expect(page.getByText('Starting level: HSK 1')).toBeVisible();
});

test('places an HSK 2 reader who picks HSK 3 at HSK 2', async ({ page }) => {
  await openPlacement(page);
  await page.getByRole('radio', { name: 'HSK 3', exact: true }).check();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await answerScenario(page, /group chat/, 'Yes, comfortably');
  await answerScenario(page, /delivery driver/, 'Yes, comfortably');
  await checkCharacters(page, 3, ['丈', '护图伞李箱', '护填格']);
  await expect(
    page.getByRole('heading', { name: 'Recommended start: HSK 2' }),
  ).toBeFocused();
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Confirm starting level').click();
  await expect(page.getByLabel('Target level').getByRole('option')).toHaveText([
    'Choose a target level',
    'HSK 3',
    'HSK 4',
    'HSK 5',
    'HSK 6',
  ]);
  await page.getByLabel('Target level').selectOption({ label: 'HSK 3' });
  await page.getByLabel('New characters per day').selectOption('5');
  await button('Continue to milestones').click();
  await expect(page.locator('.plan-rank > li > span')).toHaveText([
    'Find your way around a city.',
    'Read common dishes and drinks on a menu.',
  ]);
  await button('Save learning plan').click();
  await button('Confirm and finish setup').click();
  // All 284 HSK 3 characters, plus the one HSK 2 character marked unknown.
  await expect(
    page.getByRole('progressbar', { name: 'Characters learned' }),
  ).toHaveAttribute('aria-valuetext', '0 / 285 characters learned');
  await button('Start').click();
  await button('Continue to Learn').click();
  for (const [index, glyph] of [...'丈汽河街层'].entries()) {
    await expect(page.locator('.learn-card .design-han').first()).toHaveText(
      glyph,
    );
    if (index === 0 && hasAudio) {
      const clip = page.waitForResponse((response) =>
        response.url().includes('/pronunciation/sha256/'),
      );
      const play = page
        .locator('.learn-card')
        .getByRole('button', { name: /Play pronunciation/ });
      await play.click();
      expect((await clip).headers()['content-type']).toBe('audio/mpeg');
      // The button returns once the recording has played to its end.
      await expect(play).toBeEnabled();
      await expect(page.getByText(/unavailable/i)).toHaveCount(0);
    }
    if (index < 4) await button('Next').click();
  }
  if (!hasSentences) return;
  await button('Continue to Review').click();
  for (let index = 0; index < 15; index += 1) {
    await page.getByRole('button', { name: /Tap to Reveal/ }).click();
    await button('Got it').click();
  }
  await button('Continue to Reading').click();
  await expect(page.locator('.context-sentences > li')).toHaveCount(3);
  await expect(
    page.getByText('Read the practice words and characters.'),
  ).toHaveCount(0);
  // An HSK 2 filler that the learner turns out not to know joins the plan.
  const fillers = await page.locator('.context-character').allTextContents();
  const gap = fillers.find((glyph) => hsk2.has(glyph) && glyph !== '丈');
  expect(gap).toBeTruthy();
  await page.locator('.context-character', { hasText: gap }).first().click();
  await button('Finish').click();
  await expect(
    page.getByRole('heading', { name: 'Lesson complete' }),
  ).toBeFocused();
  await button('Return Home').click();
  await expect(
    page.getByRole('progressbar', { name: 'Characters learned' }),
  ).toHaveAttribute('aria-valuetext', '5 / 286 characters learned');
});
