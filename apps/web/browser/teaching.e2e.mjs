import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fileURLToPath, URL } from 'node:url';

const approvedChe =
  'df08b447c5aabd065570a0f84266b9701d2f27000fc2482c78228344e06aa5f6';
const audioURL =
  'https://unwash-audio.ubcguessr.com/pronunciation/sha256/' +
  approvedChe +
  '.mp3';
const audioPath = fileURLToPath(
  new URL(
    '../../../curriculum/media/pronunciation/sha256/' + approvedChe + '.mp3',
    import.meta.url,
  ),
);

async function authenticate(context, subject) {
  await context.route('**/api/trpc/*', (route) =>
    route.continue({
      headers: {
        ...route.request().headers(),
        authorization: 'Bearer ' + subject,
      },
    }),
  );
}

async function resume(page, signIn = false) {
  await page.goto('/home');
  if (signIn)
    await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'Resume Lesson' }).click();
}

for (const { subject, glyph, pronunciation, reading, sentence } of [
  {
    subject: 'simplified',
    glyph: '车',
    pronunciation: 'zh-Latn-pinyin',
    reading: 'chē',
    sentence: '车到了。',
  },
  {
    subject: 'traditional',
    glyph: '車',
    pronunciation: 'zh-Bopo',
    reading: 'ㄔㄜ',
    sentence: '車到了。',
  },
]) {
  test(
    subject + ' teaching cards use reviewed reading and keyboard audio',
    async ({ page, context }, info) => {
      await authenticate(context, subject);
      await page.setViewportSize({ width: 320, height: 900 });
      const requests = [];
      await page.route('https://unwash-audio.ubcguessr.com/**', (route) => {
        requests.push(route.request().url());
        return route.fulfill({ contentType: 'audio/mpeg', path: audioPath });
      });
      await resume(page, true);
      await page
        .getByRole('button', { name: 'Continue to Learn' })
        .press('Enter');
      const lesson = page.locator('.lesson-session');
      await expect(
        lesson.getByRole('heading', { name: 'Today’s Lesson' }),
      ).toBeVisible();
      await expect(
        lesson.getByRole('button', { name: 'Back to Home' }),
      ).toBeVisible();
      const card = page.getByRole('region', { name: 'vehicle' });
      await expect(card.locator('.design-grid')).toHaveText(glyph);
      await expect(
        card.locator('.study-reading [lang="' + pronunciation + '"]'),
      ).toHaveText(reading);
      await expect(card.getByRole('progressbar')).toHaveAttribute(
        'aria-valuetext',
        'Card 1 of 5',
      );
      await expect(card.getByRole('listitem').first()).toBeVisible();
      await expect(card.getByText(sentence, { exact: true })).toBeHidden();
      await card.getByText('Example sentence', { exact: true }).press('Enter');
      await expect(card.getByText(sentence, { exact: true })).toBeVisible();
      expect(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth,
        ),
      ).toBe(320);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      expect(requests).toEqual([]);
      const example = card.getByText('Example sentence', { exact: true });
      if (subject === 'simplified') await example.press('Enter');
      await example.blur();
      await lesson.screenshot({
        path: info.outputPath(subject + '-teaching.png'),
      });

      await card
        .getByRole('button', { name: 'Play pronunciation' })
        .press('Enter');
      await expect.poll(() => requests[0]).toBe(audioURL);
      await expect(
        card.getByRole('button', { name: 'Play pronunciation' }),
      ).toHaveAttribute('aria-disabled', 'true');
      await expect(
        card.getByRole('button', { name: 'Play pronunciation' }),
      ).toBeEnabled();
      await expect(
        card.getByText('Pronunciation audio is unavailable.'),
      ).toHaveCount(0);
      expect(requests).toEqual([audioURL]);

      await card
        .getByRole('button', { name: 'Next', exact: true })
        .press('Enter');
      await expect(page.getByRole('heading', { name: 'arrive' })).toBeFocused();
      await expect(page.getByRole('progressbar')).toHaveAttribute(
        'aria-valuetext',
        'Card 2 of 5',
      );

      page.once('dialog', (dialog) => dialog.accept());
      await page.getByRole('button', { name: 'Back to Home' }).click();
      await resume(page);
      await expect(card).toBeVisible();

      const already = (tab) =>
        tab.getByRole('button', { name: 'I Already Know This Character' });
      if (subject === 'simplified') {
        const operations = [];
        await page.route(
          '**/api/trpc/lesson.markAlreadyKnown',
          async (route) => {
            operations.push(route.request().postDataJSON().operationId);
            const response = await route.fetch({
              headers: {
                ...route.request().headers(),
                authorization: 'Bearer simplified',
              },
            });
            expect(response.ok()).toBe(true);
            if (operations.length === 1) await route.abort();
            else await route.fulfill({ response });
          },
        );
        await already(page).click();
        await expect(page.getByRole('alert')).toHaveText(
          'Lesson progress could not be saved. Try again.',
        );
        await already(page).press('Enter');
        const replacementNotice = page.getByText(
          'Marked as learned. A replacement was added to this lesson.',
        );
        await expect(replacementNotice).toBeVisible();
        expect(operations).toHaveLength(2);
        expect(operations[1]).toBe(operations[0]);
        await expect(page.getByRole('progressbar')).toHaveAttribute(
          'aria-valuetext',
          'Card 1 of 5',
        );
        await page
          .getByRole('button', { name: 'Next', exact: true })
          .press('Enter');
        await expect(page.getByRole('progressbar')).toHaveAttribute(
          'aria-valuetext',
          'Card 2 of 5',
        );
        await expect(replacementNotice).toHaveCount(0);
      } else {
        const other = await context.newPage();
        await resume(other);
        const responses = [page, other].map((tab) =>
          tab.waitForResponse((response) =>
            response.url().endsWith('/lesson.markAlreadyKnown'),
          ),
        );
        await Promise.all([already(page).click(), already(other).click()]);
        expect(
          (await Promise.all(responses))
            .map((response) => response.status())
            .sort(),
        ).toEqual([200, 409]);
        const notice = /A replacement was added|Lesson progress was refreshed/;
        await expect(page.getByText(notice)).toBeVisible();
        await expect(other.getByText(notice)).toBeVisible();
        await expect(
          page.getByRole('heading', { name: 'arrive' }),
        ).toBeVisible();
        await expect(
          other.getByRole('heading', { name: 'arrive' }),
        ).toBeVisible();
        await page.reload();
        await page.getByRole('button', { name: 'Resume Lesson' }).click();
        await expect(page.getByRole('progressbar')).toHaveAttribute(
          'aria-valuetext',
          'Card 1 of 5',
        );
        await expect(card).toHaveCount(0);
        await expect(
          page.getByRole('heading', { name: 'arrive' }),
        ).toBeVisible();
      }
    },
  );
}

test('exhaustion continues to Review and rewinding preserves Already Know', async ({
  page,
  context,
}, info) => {
  await authenticate(context, 'exhausted');
  await page.setViewportSize({ width: 320, height: 900 });
  await resume(page, true);
  await page.getByRole('button', { name: 'Continue to Learn' }).click();
  const card = page.getByRole('region', { name: 'child' });
  await expect(card.locator('.design-grid')).toHaveText('兒');
  await expect(card.getByText('Example sentence')).toHaveCount(0);
  await expect(card.getByRole('heading', { name: 'Common words' })).toHaveCount(
    0,
  );
  await page.locator('.lesson-session').screenshot({
    path: info.outputPath('optional-example-absent.png'),
  });
  await card
    .getByRole('button', { name: 'I Already Know This Character' })
    .press('Enter');
  await expect(
    page.getByText('Marked as learned. No eligible replacement is available.'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'No more characters to learn in this lesson',
    }),
  ).toBeFocused();
  await page.getByRole('button', { name: 'Continue to Review' }).click();
  await expect(
    page.getByRole('heading', { name: 'Review', exact: true }),
  ).toBeFocused();
  await expect(page.getByText('No new characters to review.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue to Reading' }).click();
  await expect(
    page.getByRole('heading', { name: 'Read', exact: true }),
  ).toBeFocused();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Learn', exact: true }).click();
  await expect(
    page.getByRole('heading', {
      name: 'No more characters to learn in this lesson',
    }),
  ).toBeVisible();
  await expect(card).toHaveCount(0);
});
