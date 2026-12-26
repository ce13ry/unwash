import { URL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('ranks milestones by keyboard and pointer, resumes, and retries without replacing a newer ranking', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const eligible = [
    { id: 'station', goal: 'Read a station sign' },
    { id: 'message', goal: 'Read a family message' },
    { id: 'menu', goal: 'Read a menu' },
  ];
  const plan = {
    revision: null,
    preferenceRevision: null,
    placementRevision: 'placement-fixture',
    track: 'mandarin-simplified',
    pronunciation: 'pinyin',
    start: { ordinal: 1, label: 'HSK 1' },
    targets: [
      { ordinal: 1, label: 'HSK 1' },
      { ordinal: 2, label: 'HSK 2' },
    ],
    target: null,
    pace: null,
    eligible: [],
    ranking: null,
  };
  const rankAttempts = [];
  await context.route('**/api/trpc/onboarding.*', async (route) => {
    const endpoint = new URL(route.request().url()).pathname.split('.').at(-1);
    if (endpoint === 'getState') {
      await route.fulfill({
        json: {
          result: {
            data: {
              nextStep: 'plan',
              track: 'mandarin-simplified',
              pronunciation: 'pinyin',
            },
          },
        },
      });
      return;
    }
    if (route.request().method() === 'POST') {
      const input = route.request().postDataJSON();
      if (endpoint === 'rankMilestones') rankAttempts.push(input.operationId);
      if (input.operationId !== plan.revision) {
        if (input.revision !== plan.revision) {
          await route.fulfill({ status: 409, json: {} });
          return;
        }
        expect(input.placementRevision).toBe(plan.placementRevision);
        plan.revision = input.operationId;
        if (endpoint === 'savePlan') {
          plan.target = input.target;
          plan.pace = input.pace;
          plan.eligible = eligible;
        } else {
          plan.ranking = input.ranking;
          if (rankAttempts.length === 1) {
            await route.abort();
            return;
          }
        }
      }
    }
    await route.fulfill({ json: { result: { data: plan } } });
  });

  await page.goto('/onboarding');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByLabel('Target level').selectOption({ label: 'HSK 2' });
  await page.getByLabel('New characters per day').selectOption('6');
  await page.getByRole('button', { name: 'Continue to milestones' }).click();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Rank your milestones' }),
  ).toBeFocused();
  const other = await context.newPage();
  await other.goto('/onboarding');
  await expect(
    other.getByRole('heading', { name: 'Rank your milestones' }),
  ).toBeVisible();

  const up = page.getByRole('button', {
    name: 'Move up: Read a family message',
  });
  await up.focus();
  await page.keyboard.press('Space');
  await expect(up).toBeFocused();
  await expect(page.getByRole('status')).toContainText(
    'Moved to position 1 of 3',
  );
  await page
    .getByRole('button', { name: 'Move down: Read a station sign' })
    .click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth ===
        globalThis.document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await page.getByRole('button', { name: 'Save learning plan' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Your plan could not be saved',
  );
  await page.getByRole('button', { name: 'Save learning plan' }).click();
  await expect(
    page.getByRole('heading', { name: 'Learning plan saved' }),
  ).toBeFocused();
  expect(rankAttempts[1]).toBe(rankAttempts[0]);
  const order = ['Read a family message', 'Read a menu', 'Read a station sign'];
  await expect(page.getByRole('listitem')).toHaveText(order);
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveText(order);

  await other.getByRole('button', { name: 'Save learning plan' }).click();
  await expect(other.getByRole('alert')).toContainText(
    'Your plan may have changed',
  );
  await expect(other.getByRole('listitem')).toHaveText(order);
});

test('protects Home, retries final confirmation, and sends a second tab to the committed profile', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const ready = {
    track: 'mandarin-simplified',
    pronunciation: 'pinyin',
    start: 'HSK 1',
    target: 'HSK 2',
    pace: 7,
  };
  const plan = {
    revision: 'ranked-fixture',
    preferenceRevision: 'preferences-fixture',
    placementRevision: 'placement-fixture',
    track: ready.track,
    pronunciation: ready.pronunciation,
    pace: ready.pace,
    start: { ordinal: 1, label: ready.start },
    target: 2,
    targets: [{ ordinal: 2, label: ready.target }],
    eligible: [{ id: 'transit', goal: 'Read transit signs' }],
    ranking: ['transit'],
  };
  let completed = false;
  let homeRequests = 0;
  const attempts = [];
  await context.route('**/api/trpc/**', async (route) => {
    const procedure = new URL(route.request().url()).pathname.split('/').at(-1);
    expect(route.request().headers().authorization).toBe('Bearer fixture');
    if (procedure === 'onboarding.getState') {
      await route.fulfill({
        json: { result: { data: { nextStep: completed ? 'home' : 'plan' } } },
      });
    } else if (procedure === 'onboarding.getPlan') {
      expect(completed).toBe(false);
      await route.fulfill({ json: { result: { data: plan } } });
    } else if (procedure === 'onboarding.confirmOnboarding') {
      const input = route.request().postDataJSON();
      expect(input).toMatchObject({
        revision: plan.revision,
        preferenceRevision: plan.preferenceRevision,
        placementRevision: plan.placementRevision,
      });
      attempts.push(input.operationId);
      if (!completed) {
        completed = true;
        await route.abort();
      } else {
        await route.fulfill({
          json: { result: { data: { completed: true } } },
        });
      }
    } else {
      expect(procedure).toBe('home.getDashboard');
      expect(completed).toBe(true);
      homeRequests++;
      await route.fulfill({
        json: {
          result: {
            data: {
              profile: ready,
              action: 'unavailable',
              timezone: 'UTC',
              progress: null,
              week: [],
              serverNow: '2026-12-25T12:00:00Z',
              nextUnlock: '2026-12-26T00:00:00Z',
            },
          },
        },
      });
    }
  });

  await page.goto('/home');
  await expect(
    page.getByRole('button', { name: 'Sign in fixture' }),
  ).toBeVisible();
  expect(homeRequests).toBe(0);
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(
    page.getByRole('heading', { name: 'Learning plan saved' }),
  ).toBeVisible();
  expect(homeRequests).toBe(0);
  const other = await context.newPage();
  await other.goto('/onboarding');
  await expect(
    other.getByRole('button', { name: 'Confirm and finish setup' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Confirm and finish setup' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Setup could not be confirmed',
  );
  await page.getByRole('button', { name: 'Confirm and finish setup' }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(
    page.getByRole('heading', { name: 'Your learning profile is ready' }),
  ).toBeFocused();
  expect(attempts).toEqual([attempts[0], attempts[0]]);
  await expect(
    other.getByRole('heading', { name: 'Your learning profile is ready' }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await other.goto('/onboarding/placement');
  await expect(other).toHaveURL(/\/home$/);
  await expect(
    other.getByRole('button', { name: 'Confirm and finish setup' }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByText('HSK 1 to HSK 2 · 7 new characters per day'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    other.getByRole('button', { name: 'Sign in fixture' }),
  ).toBeVisible();
});
