import { URL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { smallTouchTargets } from './touch-targets.mjs';

test.use({ timezoneId: 'UTC', reducedMotion: 'reduce', actionTimeout: 8_000 });

for (const viewport of [
  { width: 320, height: 800 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test.describe(`release story at ${viewport.width}px`, () => {
    test.use({ viewport });

    test('one learner signs in, learns, practices, reviews, and saves settings', async ({
      page,
    }) => {
      test.setTimeout(90_000);
      let learningDay = 'lesson';
      const button = (name) => page.getByRole('button', { name, exact: true });
      const heading = (name) =>
        page.getByRole('heading', { name, exact: true });
      const activate = (name) => button(name).press('Enter');
      async function checkScreen(name) {
        await test.step(`Accessibility and reflow on ${name}`, async () => {
          expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
            [],
          );
          expect(
            await page
              .locator('html')
              .evaluate((element) => element.scrollWidth),
          ).toBe(viewport.width);
          if (viewport.width < 640)
            expect.soft(await smallTouchTargets(page), name).toEqual([]);
        });
      }

      await page.goto('/home');
      await expect(button('Sign in fixture')).toBeVisible();
      await checkScreen('sign-in');
      const origin = new URL(page.url()).origin;
      const scenario = await page.request.post(
        '/api/__fixtures/scenario?scenario=onboarding',
        { headers: { origin } },
      );
      expect(scenario.ok()).toBe(true);
      const { subject } = await scenario.json();
      await page.route('**/api/trpc/*', async (route) => {
        const headers = route.request().headers();
        expect(headers.authorization).toBe('Bearer fixture');
        await route.continue({
          headers: {
            ...headers,
            authorization: 'Bearer ' + subject,
            'x-unwash-story-day': learningDay,
          },
        });
      });

      await activate('Sign in fixture');
      await expect(heading('Choose your Mandarin track')).toBeFocused();
      await checkScreen('track selection');
      const simplified = page.getByRole('radio', {
        name: /Simplified Mandarin/,
      });
      await page.keyboard.press('Tab');
      await expect(simplified).toBeFocused();
      await page.keyboard.press('Space');
      await page.keyboard.press('Tab');
      await expect(button('Continue')).toBeFocused();
      await expect(button('Continue')).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Enter');
      await page.getByRole('radio', { name: /Pinyin/ }).press('Space');
      await activate('Continue');
      await activate('Start placement');
      const answers = [/I don.t know/, 'Usually, on my own', /I.m not sure/];
      const question = (number) =>
        expect(page.getByRole('progressbar')).toHaveAttribute(
          'aria-valuetext',
          new RegExp(`^Question ${number} of 5`),
        );
      for (const [index, answer] of answers.entries()) {
        await question(index + 1);
        await page.getByRole('radio', { name: answer }).press('Space');
        await activate('Continue');
      }
      await question(4);
      await checkScreen('reading diagnosis');
      await activate('I recognize all characters');
      await question(5);
      await activate('I recognize all characters');
      await activate('Confirm starting level');
      await page.getByLabel('Target level').selectOption({ label: 'HSK 3' });
      await page.getByLabel('New characters per day').selectOption('5');
      await activate('Continue to milestones');
      await expect(heading('Rank your milestones')).toBeFocused();
      await checkScreen('milestone ranking');
      await activate('Save learning plan');
      await activate('Confirm and finish setup');

      await expect(button('Start')).toBeVisible();
      await checkScreen('Monday Home');
      await activate('Start');
      await expect(heading('Warmup')).toBeFocused();
      await checkScreen('warmup');
      await activate('Continue to Learn');
      await checkScreen('teaching');
      for (let card = 0; card < 4; card += 1) await activate('Next');
      await activate('Continue to Review');
      const reveal = page.getByRole('button', { name: /Tap to Reveal/ });
      for (let pass = 0; pass < 15; pass += 1) {
        await reveal.press('Enter');
        if (pass === 0) {
          await expect(
            page.getByRole('group').filter({ has: page.getByRole('heading') }),
          ).toBeFocused();
          await checkScreen('revealed lesson card');
        }
        await activate('Got it');
      }
      await activate('Continue to Reading');
      await expect(heading('Read')).toBeFocused();
      await checkScreen('in-context reading');
      if (
        await page
          .getByText('No reviewed sentences are available for this bundle.')
          .isVisible()
      )
        test.info().annotations.push({
          type: 'curriculum gap',
          description:
            'The pilot has no compatible reading for this fresh bundle.',
        });
      await activate('Finish');
      await expect(
        page
          .getByRole('list', { name: 'Characters covered' })
          .getByRole('listitem'),
      ).toHaveCount(5);
      await activate('Return Home');
      await expect(page.getByText('Completed', { exact: true })).toBeVisible();

      learningDay = 'practice';
      await page.reload();
      await activate('This Week’s Flashcards');
      const passSaved = page.waitForResponse((response) =>
        response.url().endsWith('/api/trpc/practice.recordPass'),
      );
      for (let card = 1; card <= 5; card += 1) {
        await expect(page.getByText(`Card ${card} of 5`)).toBeVisible();
        if (card > 1) await expect(reveal).toBeFocused();
        await reveal.press('Enter');
        if (card === 1) await checkScreen('weekly flashcards');
        await activate('Got it');
      }
      expect((await passSaved).ok()).toBe(true);
      await expect(button('Try Again')).toBeFocused();
      await activate('Return Home');

      learningDay = 'review';
      await page.reload();
      await expect(button('Start')).toHaveCount(0);
      await activate('Start review');
      for (let card = 1; card <= 5; card += 1) {
        await expect(page.getByText(`Character ${card} of 5`)).toBeVisible();
        await reveal.press('Space');
        if (card === 1) await checkScreen('Sunday review');
        if (card < 5) await activate('Next character');
      }
      await activate('See weekly report');
      await expect(heading('Weekly report')).toBeFocused();
      await expect(page.getByRole('definition')).toHaveText([
        '2',
        '5',
        '5',
        '0',
      ]);
      await checkScreen('weekly report');
      const savedReport = await page.locator('.weekly-report').innerText();

      learningDay = 'history';
      await page.reload();
      await activate('Activity history');
      await expect(heading('Activity history')).toBeFocused();
      await checkScreen('activity history');
      const savedSunday = page.getByRole('button', {
        name: /Sunday.*View weekly report/,
      });
      await savedSunday.press('Enter');
      await expect(heading('Weekly report')).toBeFocused();
      expect(await page.locator('.weekly-report').innerText()).toBe(
        savedReport,
      );
      await activate('Back to calendar');
      await expect(savedSunday).toBeFocused();
      await activate('Back to Home');
      await expect(button('Activity history')).toBeFocused();

      await activate('Settings');
      await expect(heading('Settings')).toBeFocused();
      await checkScreen('settings');
      const pace = page.getByLabel('New characters per lesson');
      await expect(pace).toHaveValue('5');
      await pace.selectOption('10');
      await activate('Save lesson size');
      await expect(page.getByRole('status')).toHaveText(
        'Daily lesson size saved.',
      );
      await activate('Back to Home');
      await expect(button('Settings')).toBeFocused();
      await page.reload();
      await activate('Settings');
      await expect(pace).toHaveValue('10');
    });
  });
}
