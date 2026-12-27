import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({
  viewport: { width: 320, height: 800 },
  timezoneId: 'UTC',
  reducedMotion: 'reduce',
  actionTimeout: 8_000,
});

const family = 'Read short family messages.';
const transit = 'Read transit signs and short travel directions.';

for (const goal of [family, transit]) {
  test(`ranking ${goal} first leads to its reading challenge`, async ({
    page,
  }, info) => {
    test.setTimeout(180_000);
    const button = (name) => page.getByRole('button', { name, exact: true });
    const heading = (name) => page.getByRole('heading', { name, exact: true });
    const activate = async (name) => {
      const control = button(name);
      await expect(control).toBeEnabled();
      await control.press('Enter');
    };
    async function checkPhoneLayout() {
      expect(
        await page.locator('html').evaluate((element) => element.scrollWidth),
      ).toBe(320);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    }

    await page.goto('/scenarios');
    await page.getByRole('button', { name: /^Try two reading goals/ }).click();
    await page
      .getByRole('radio', { name: /Simplified Mandarin/ })
      .press('Space');
    await activate('Continue');
    await page.getByRole('radio', { name: /Pinyin/ }).press('Space');
    await activate('Continue');
    await activate('Start placement');
    async function question(number) {
      await expect(page.getByRole('progressbar')).toHaveAttribute(
        'aria-valuetext',
        new RegExp(`^Question ${number} of 5`),
      );
    }
    const answers = [/I don.t know/, 'Usually, on my own', /I.m not sure/];
    for (const [index, answer] of answers.entries()) {
      await question(index + 1);
      await page.getByRole('radio', { name: answer }).press('Space');
      await activate('Continue');
    }
    await question(4);
    const unknown = page.getByRole('checkbox', { name: /^Unknown character/ });
    await unknown.nth(0).check();
    await unknown.nth(1).check();
    await activate('Continue');
    await question(5);
    await activate('I recognize all characters');
    await expect(heading('Recommended start: HSK 1')).toBeFocused();
    await activate('Confirm starting level');
    await page.getByLabel('Target level').selectOption({ label: 'HSK 2' });
    await page.getByLabel('New characters per day').selectOption('5');
    await activate('Continue to milestones');
    await expect(heading('Rank your milestones')).toBeFocused();
    await checkPhoneLayout();
    if (goal === transit) {
      const status = (text) =>
        page.getByRole('status').filter({ hasText: text });
      await button('Reorder: ' + transit).press('Space');
      await expect(status('position 2 of 2')).toBeAttached();
      await page.keyboard.press('ArrowUp');
      await expect(status('Over position 1 of 2')).toBeAttached();
      await page.keyboard.press('Space');
      await expect(status('Moved to position 1 of 2')).toBeAttached();
    }
    await activate('Save learning plan');
    await activate('Confirm and finish setup');
    const priorities = page.getByRole('list', {
      name: 'Prioritized milestones',
    });
    const showMilestones = () =>
      page.getByText('All milestones (2)', { exact: true }).press('Enter');
    await showMilestones();
    await expect(priorities.getByRole('listitem')).toContainText([
      goal,
      goal === family ? transit : family,
    ]);
    await page.reload();
    await showMilestones();
    await expect(priorities.getByRole('listitem').first()).toContainText(goal);

    const advanceDay = async (number) => {
      await activate('Advance preview day');
      await expect(page.locator('time[aria-current="date"]')).toHaveAttribute(
        'datetime',
        `2030-01-${String(7 + number).padStart(2, '0')}`,
      );
    };
    async function finishLesson({ glyphs, playAudio = false, reading } = {}) {
      await activate('Start');
      await expect(heading('Warmup')).toBeFocused();
      const warmup = page.locator('.warmup-card');
      if (await warmup.isVisible()) {
        const status = warmup.getByRole('status');
        const total = Number((await status.innerText()).split(' ').at(-1));
        for (let index = 1; index <= total; index += 1) {
          await page
            .getByRole('button', { name: /Tap to Reveal/ })
            .press('Enter');
          if (index < total) await activate('Next character');
        }
      }
      await activate('Continue to Learn');
      if (glyphs) {
        const card = page.locator('.learn-card');
        for (const [index, glyph] of [...glyphs].entries()) {
          await expect(card.locator('.design-han').first()).toHaveText(glyph);
          if (index === 0 && playAudio) {
            const audio = page.waitForResponse((response) =>
              response.url().includes('/pronunciation/sha256/'),
            );
            await card
              .getByRole('button', { name: /Play pronunciation/ })
              .click();
            expect((await audio).ok()).toBe(true);
          }
          if (index === 0) await checkPhoneLayout();
          if (index < glyphs.length - 1) await activate('Next');
        }
      } else {
        for (let index = 0; index < 4; index += 1) await activate('Next');
      }
      await activate('Continue to Review');
      for (let pass = 0; pass < 15; pass += 1) {
        await page
          .getByRole('button', { name: /Tap to Reveal/ })
          .press('Enter');
        await activate('Got it');
      }
      await activate('Continue to Reading');
      await expect(page.locator('.context-sentences > li')).toHaveCount(3);
      if (reading)
        await expect(page.locator('.context-sentences')).toContainText(reading);
      await activate('Finish');
      await expect(heading('Lesson complete')).toBeFocused();
    }

    // Core characters share each lesson, so transit needs two weeks. Sundays have no lesson.
    const lessonDays =
      goal === family ? [0, 1, 2] : [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12];
    let currentDay = 0;
    for (const day of lessonDays) {
      while (currentDay < day) {
        currentDay += 1;
        await advanceDay(currentDay);
      }
      await finishLesson(
        day === 0
          ? {
              glyphs: goal === family ? '我到了吃饭' : '车到了吃饭',
              playAudio: true,
            }
          : undefined,
      );
      if (day !== lessonDays.at(-1)) await activate('Return Home');
    }

    await activate('Continue');
    await expect(heading('Milestone reached')).toBeFocused();
    const passage =
      goal === family
        ? '我到家了。你在哪儿？'
        : '地铁到站了。请下车。出口在左边。';
    await expect(page.locator('.milestone-passage')).toHaveText(passage);
    await expect(page.locator('.milestone-passage')).toHaveAttribute(
      'lang',
      'zh-Hans',
    );
    await checkPhoneLayout();
    const answer = page.getByText(
      goal === family
        ? 'They are home and are asking where you are.'
        : 'The exit is on the left.',
      { exact: true },
    );
    await expect(answer).toBeHidden();
    await page.getByText('Check your answer', { exact: true }).press('Enter');
    await expect(answer).toBeVisible();
    await activate('Return Home');

    // The passage stays available after its first showing.
    await activate('Finished milestones');
    await expect(heading('Finished milestones')).toBeFocused();
    await expect(page.locator('.milestone-passage')).toHaveText(passage);
    await expect(answer).toBeHidden();
    await checkPhoneLayout();
    await page
      .locator('.finished-milestones')
      .screenshot({ path: info.outputPath('finished-milestones.png') });
    await activate('Return Home');

    if (goal === family) {
      await activate('This Week’s Flashcards');
      await expect(heading('This Week’s Flashcards')).toBeFocused();
      await expect(page.getByText('Card 1 of 15')).toBeVisible();
      await activate('Back to Home');
      await activate('All Flashcards');
      await expect(heading('All Flashcards')).toBeFocused();
      await expect(button('Practice all characters')).toBeVisible();
      await activate('Back to Home');
      for (let day = 3; day <= 6; day += 1) await advanceDay(day);
      await expect(button('Start')).toHaveCount(0);
      await activate('Start review');
      for (let index = 1; index <= 15; index += 1) {
        await expect(page.getByText(`Character ${index} of 15`)).toBeVisible();
        await page
          .getByRole('button', { name: /Tap to Reveal/ })
          .press('Enter');
        if (index < 15) await activate('Next character');
      }
      await activate('See weekly report');
      await expect(heading('Weekly report')).toBeFocused();
      await expect(
        page.getByText('Milestone reached: ' + family),
      ).toBeVisible();
      await page.reload();
      await activate('View weekly report');
      await expect(
        page.getByText('Milestone reached: ' + family),
      ).toBeVisible();

      await page.goto('/scenarios');
      const review = page.locator('#reading-goals-review');
      await review
        .getByText('Review sample passages and pronunciation')
        .press('Enter');
      const clips = review.locator('audio');
      await expect(clips).toHaveCount(5);
      await expect(review).toContainText('爸妈在家吃晚饭。');
      for (const clip of await clips.all()) {
        const file = await page.request.get(await clip.getAttribute('src'));
        expect(file.ok()).toBe(true);
        expect(file.headers()['content-type']).toContain('audio/mpeg');
      }
      await page
        .getByRole('button', { name: /^Try the family meals lesson/ })
        .click();
      await finishLesson({ glyphs: '爸晚妈吃饭', reading: '爸妈在家吃晚饭。' });
    }
  });
}
