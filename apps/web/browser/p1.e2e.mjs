import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('resumes preferences, retries a lost response, rejects stale tabs, and signs out across tabs', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const state = {
    track: null,
    revision: null,
    pronunciation: null,
    nextStep: 'track',
    availableTracks: ['mandarin-simplified', 'mandarin-traditional'],
  };
  const submitted = [];
  const accepted = new Set();
  let reads = 0;
  await context.route('**/api/trpc/onboarding.*', async (route) => {
    expect(route.request().headers().authorization).toBe('Bearer fixture');
    if (route.request().method() === 'GET') reads += 1;
    else {
      const command = route.request().postDataJSON();
      submitted.push(command.operationId);
      if (!accepted.has(command.operationId)) {
        if (command.revision !== state.revision) {
          await route.fulfill({ status: 409, json: {} });
          return;
        }
        accepted.add(command.operationId);
        state.revision = command.operationId;
        if (command.step === 'track') {
          state.track = command.track;
          state.nextStep = 'pronunciation';
        } else {
          state.pronunciation = command.pronunciation;
          state.nextStep = 'placement';
          // The first pronunciation save is stored, but its response is lost.
          await route.abort();
          return;
        }
      }
    }
    await route.fulfill({ json: { result: { data: state } } });
  });

  await page.goto('/onboarding/pronunciation');
  await expect(
    page.getByRole('button', { name: 'Sign in fixture' }),
  ).toBeVisible();
  expect(reads).toBe(0);
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await expect(page).toHaveURL(/\/onboarding\/track$/);
  await page.getByRole('radio', { name: 'Traditional Mandarin' }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByText(/Pinyin|Zhuyin/)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth ===
        globalThis.document.documentElement.clientWidth,
    ),
  ).toBe(true);

  const other = await context.newPage();
  await other.setViewportSize({ width: 1440, height: 900 });
  await other.goto('/onboarding/pronunciation');
  await expect(other).toHaveURL(/\/onboarding\/track$/);
  await expect(
    other.getByRole('radio', { name: 'Simplified Mandarin' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('Saving failed');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(
    page.getByRole('heading', { name: 'Preferences saved' }),
  ).toBeVisible();
  expect(submitted).toHaveLength(3);
  expect(submitted[2]).toBe(submitted[1]);
  expect(state.pronunciation).toBe('pinyin');
  await expect(page.getByText(/Pinyin|Zhuyin/)).toHaveCount(0);
  await page.goBack();
  await expect(
    page.getByRole('radio', { name: 'Traditional Mandarin' }),
  ).toBeChecked();
  await page.goForward();
  await expect(
    page.getByRole('heading', { name: 'Preferences saved' }),
  ).toBeVisible();

  await other.getByRole('radio', { name: 'Simplified Mandarin' }).check();
  await other.getByRole('button', { name: 'Continue' }).click();
  await expect(other.getByRole('alert')).toContainText(
    'Review the latest choices',
  );
  await expect(
    other.getByRole('radio', { name: 'Traditional Mandarin' }),
  ).toBeChecked();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    other.getByRole('button', { name: 'Sign in fixture' }),
  ).toBeVisible();
  await expect(other.getByRole('radio')).toHaveCount(0);
});
