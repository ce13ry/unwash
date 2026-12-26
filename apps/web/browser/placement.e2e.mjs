import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const root = new URL(
  '../../../curriculum/releases/mandarin-simplified/s04-transit-v1/',
  import.meta.url,
);
const placement = JSON.parse(
  readFileSync(new URL('placement.json', root), 'utf8'),
);
const sentences = JSON.parse(
  readFileSync(new URL('sentences.json', root), 'utf8'),
);
const questions = placement.map((item) => {
  if (item.step !== 'edge') return item;
  const sentence = sentences.find(({ id }) => id === item.sentenceId);
  return {
    ...item,
    text: sentence.text,
    positions: sentence.spans.map(({ start }) => start),
  };
});

test('resumes placement, marks repeated occurrences by keyboard and asks for explicit confirmation', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const state = {
    track: 'mandarin-simplified',
    revision: null,
    preferenceRevision: null,
    releaseId: '019b54a0-2000-7000-8000-000000000401',
    questions,
    answers: {},
    recommendation: null,
  };
  await context.route('**/api/trpc/onboarding.*', async (route) => {
    const endpoint = new URL(route.request().url()).pathname.split('.').at(-1);
    if (endpoint === 'getState') {
      const nextStep = state.recommendation?.confirmed
        ? 'plan'
        : state.revision
          ? 'diagnosis'
          : 'placement';
      await route.fulfill({
        json: {
          result: {
            data: {
              revision: null,
              nextStep,
              track: state.track,
              pronunciation: 'pinyin',
              availableTracks: [state.track],
            },
          },
        },
      });
      return;
    }
    if (endpoint === 'getPlan') {
      await route.fulfill({
        json: {
          result: {
            data: {
              revision: null,
              placementRevision: state.revision,
              start: { ordinal: 2, label: 'HSK 2' },
              targets: [{ ordinal: 2, label: 'HSK 2' }],
              target: null,
              pace: null,
              eligible: [],
              ranking: null,
            },
          },
        },
      });
      return;
    }
    if (route.request().method() === 'POST') {
      const input = route.request().postDataJSON();
      expect(input.releaseId).toBe(state.releaseId);
      expect(input.revision).toBe(state.revision);
      state.revision = input.operationId;
      if (endpoint === 'saveDiagnosisAnswer') {
        state.answers[input.questionId] = input.answer;
        if (Object.keys(state.answers).length === questions.length)
          state.recommendation = {
            label: 'HSK 2',
            atUpperLimit: true,
            confirmed: false,
          };
      } else {
        expect(endpoint).toBe('confirmPlacement');
        state.recommendation.confirmed = true;
      }
    }
    await route.fulfill({ json: { result: { data: state } } });
  });

  await page.goto('/onboarding');
  await page.getByRole('button', { name: 'Sign in fixture' }).click();
  await page.getByRole('button', { name: 'Start placement' }).click();
  await expect(
    page.getByRole('heading', { name: questions[0].prompt }),
  ).toBeFocused();
  await page.getByRole('radio', { name: 'I don’t know' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: questions[1].prompt }),
  ).toBeFocused();
  await page.getByRole('radio', { name: 'Usually, on my own' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(
    page.getByRole('heading', { name: questions[2].prompt }),
  ).toBeFocused();
  await page.getByRole('radio', { name: 'I’m not sure' }).check();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('progressbar')).toHaveAttribute(
    'aria-valuetext',
    'Question 4 of 5 · 2 left',
  );
  const firstTrain = page.getByRole('checkbox', {
    name: 'Unknown character 车, position 1',
  });
  const laterTrain = page.getByRole('checkbox', {
    name: 'Unknown character 车, position 6',
  });
  await laterTrain.focus();
  await page.keyboard.press('Space');
  await expect(laterTrain).toBeChecked();
  await expect(firstTrain).not.toBeChecked();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth ===
        globalThis.document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page
    .getByRole('button', { name: 'I recognize all characters' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Recommended start: HSK 2' }),
  ).toBeFocused();
  expect(state.answers['edge-arrival-question']).toEqual([6]);
  expect(state.answers['edge-directions-question']).toEqual([]);
  expect(state.recommendation.confirmed).toBe(false);

  await page.getByRole('button', { name: 'Confirm starting level' }).click();
  await expect(
    page.getByRole('heading', { name: 'Set your target and pace' }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Set your target and pace' }),
  ).toBeVisible();
  expect(state.recommendation.confirmed).toBe(true);
});
