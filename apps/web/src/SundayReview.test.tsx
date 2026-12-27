import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SundayReview } from './SundayReview';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Save = { operationId: string; week: string; sendBack: string[] };
const reply = (data: object, status = 200) =>
  Promise.resolve({ ok: status === 200, status, json: async () => data });
const getToken = async () => 'token';
const report = {
  schemaVersion: 1,
  weekStart: '2026-03-02',
  weekEnd: '2026-03-08',
  daysPracticed: 5,
  charactersLearned: 2,
  charactersReviewed: 7,
  charactersSentBack: 1,
  milestonesReached: [{ id: 'menu', goal: 'Menus' }],
  progress: {
    learned: 20,
    target: 300,
    next: { id: 'news', goal: 'News', remaining: 1 },
  },
};
const review = (glyphs: string[]) => ({
  action: 'review',
  week: '2026-03-02',
  track: 'mandarin-simplified',
  pronunciation: 'pinyin',
  cards: glyphs.map((glyph) => ({
    characterId: glyph,
    glyph,
    gloss: 'gloss ' + glyph,
    pinyin: 'pinyin',
    zhuyin: 'zhuyin',
    audioKey: null,
    requeued: false,
  })),
});

function open(
  opened: object,
  save: (input: Save) => ReturnType<typeof reply> = () =>
    reply({ result: { data: { action: 'report', created: true, report } } }),
) {
  vi.stubGlobal(
    'fetch',
    vi.fn((path: string, init: RequestInit) =>
      path.endsWith('weekly.openReview')
        ? reply({ result: { data: opened } })
        : save(JSON.parse(String(init.body)) as Save),
    ),
  );
  render(
    <SundayReview
      getToken={getToken}
      onExit={vi.fn()}
      onOpenAll={vi.fn()}
      onDirty={vi.fn()}
    />,
  );
}
const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }));

it('shows a saved report without a review', async () => {
  open({ action: 'report', report });
  expect(
    await screen.findByRole('heading', { name: 'Weekly report' }),
  ).toBeTruthy();
  expect(screen.getByText('March 2')).toBeTruthy();
  expect(screen.getByText('Milestone reached: Menus')).toBeTruthy();
  expect(
    screen.getByText('1 character to the next milestone: News'),
  ).toBeTruthy();
  expect(screen.getByText('20 of 300 characters learned')).toBeTruthy();
});

it('offers the report when every character was already sent back', async () => {
  const saves: Save[] = [];
  open(review([]), (input) => {
    saves.push(input);
    return reply({
      result: { data: { action: 'report', created: true, report } },
    });
  });
  expect(await screen.findByText(/are back in To-Learn/)).toBeTruthy();
  await press('See weekly report');
  await screen.findByRole('heading', { name: 'Weekly report' });
  expect(saves[0]).toMatchObject({ week: '2026-03-02', sendBack: [] });
});

it('uses a new operation when the choices change after a failed save', async () => {
  const saves: Save[] = [];
  open(review(['车']), (input) => {
    saves.push(input);
    return reply({}, 500);
  });
  await press(/Tap to Reveal/);
  await press('See weekly report');
  await screen.findByRole('alert');
  await press('See weekly report');
  await screen.findByRole('alert');
  vi.stubGlobal('confirm', () => true);
  await press('Send back to To-Learn');
  await press('See weekly report');
  await screen.findByRole('alert');
  expect(saves[1]).toEqual(saves[0]);
  expect(saves[2]!.sendBack).toEqual(['车']);
  expect(saves[2]!.operationId).not.toBe(saves[0]!.operationId);
});

it('says when another device saved the report first', async () => {
  open(review(['车']), () =>
    reply({ result: { data: { action: 'report', created: false, report } } }),
  );
  await press(/Tap to Reveal/);
  vi.stubGlobal('confirm', () => true);
  await press('Send back to To-Learn');
  await press('See weekly report');
  expect(
    await screen.findByText(/already saved on another device/),
  ).toBeTruthy();
});

it('stops when the review can no longer be saved', async () => {
  open(review(['车']), () => reply({}, 409));
  await press(/Tap to Reveal/);
  await press('See weekly report');
  expect((await screen.findByRole('alert')).textContent).toMatch(
    /can no longer be saved/,
  );
});
