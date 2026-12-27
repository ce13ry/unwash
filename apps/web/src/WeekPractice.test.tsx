import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WeekPractice } from './WeekPractice';

type Pass = {
  operationId: string;
  week: string;
  attempts: { characterId: string; result: string; decision?: string }[];
};

// Keeps cards in the order they are listed. A test can shuffle them instead.
beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const reply = (data: object, ok = true) =>
  Promise.resolve({ ok, status: ok ? 200 : 500, json: async () => data });
const getToken = async () => 'token';

function open(deck: object, save: (pass: Pass) => boolean = () => true) {
  const onExit = vi.fn();
  const onOpenLesson = vi.fn();
  vi.stubGlobal(
    'fetch',
    vi.fn((_path: string, init: RequestInit) =>
      init.method === 'POST'
        ? reply(
            { result: { data: {} } },
            save(JSON.parse(String(init.body)) as Pass),
          )
        : reply({ result: { data: deck } }),
    ),
  );
  render(
    <WeekPractice
      getToken={getToken}
      onExit={onExit}
      onOpenLesson={onOpenLesson}
      onOpenAll={vi.fn()}
    />,
  );
  return { onExit, onOpenLesson };
}

const deck = {
  action: 'deck',
  week: '2026-03-02',
  track: 'mandarin-simplified',
  pronunciation: 'pinyin',
  cards: ['车', '站'].map((glyph) => ({
    characterId: glyph,
    glyph,
    gloss: 'gloss ' + glyph,
    pinyin: 'pinyin',
    zhuyin: 'zhuyin',
    audioKey: null,
    learned: true,
    recent: [] as string[],
  })),
};

async function answer(name: 'Missed' | 'Got it') {
  fireEvent.click(await screen.findByRole('button', { name: /Tap to Reveal/ }));
  fireEvent.click(screen.getByRole('button', { name }));
}

it.each([
  ['empty', /no characters to practice this week/],
  ['unavailable', /temporarily unavailable/],
])('explains why there is no deck: %s', async (action, message) => {
  open({ action });
  expect(await screen.findByText(message)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Lesson/ })).toBeNull();
});

it('sends the learner to an unfinished lesson', async () => {
  const { onOpenLesson } = open({ action: 'lesson_first' });
  fireEvent.click(
    await screen.findByRole('button', { name: 'Go to Today’s Lesson' }),
  );
  expect(onOpenLesson).toHaveBeenCalledOnce();
});

it('keeps a failed pass through the next one and saves both once', async () => {
  const saved: Pass[] = [];
  const tried: string[] = [];
  let online = false;
  const { onExit } = open(deck, (pass) => {
    tried.push(pass.operationId);
    if (online) saved.push(pass);
    return online;
  });
  await answer('Missed');
  await answer('Got it');
  expect(await screen.findByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
  online = true;
  await answer('Got it');
  fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }));
  expect(onExit).toHaveBeenCalledOnce();
  await waitFor(() => expect(saved).toHaveLength(2));
  expect(
    saved.map(({ attempts }) => attempts.map(({ result }) => result)),
  ).toEqual([['missed', 'got_it'], ['got_it']]);
  expect(tried).toEqual([
    saved[0]!.operationId,
    saved[0]!.operationId,
    saved[1]!.operationId,
  ]);
});

const cards = (count: number, recent: string[] = []) =>
  Array.from({ length: count }, (_, index) => ({
    ...deck.cards[0]!,
    characterId: 'card-' + index,
    recent,
  }));

it('saves every ten answers and the rest at the end of the pass', async () => {
  const saved: Pass[] = [];
  open({ ...deck, cards: cards(23) }, (pass) => Boolean(saved.push(pass)));
  for (let card = 0; card < 10; card += 1) await answer('Got it');
  await waitFor(() => expect(saved).toHaveLength(1));
  for (let card = 10; card < 23; card += 1) await answer('Got it');
  await waitFor(() => expect(saved).toHaveLength(3));
  expect(saved.map(({ attempts }) => attempts.length)).toEqual([10, 10, 3]);
  expect(
    saved.flatMap(({ attempts }) =>
      attempts.map(({ characterId }) => characterId),
    ),
  ).toEqual(cards(23).map(({ characterId }) => characterId));
  expect(new Set(saved.map(({ operationId }) => operationId)).size).toBe(3);
  expect(saved[0]!.week).toBe('2026-03-02');
});

it('does not blame the prompt for an earlier save that failed', async () => {
  const eleven = cards(11);
  eleven[10]!.recent = ['missed', 'missed'];
  let fail: (reason: Error) => void = () => undefined;
  open({ ...deck, cards: eleven });
  for (let card = 0; card < 9; card += 1) await answer('Got it');
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise((_, reject) => (fail = reject))),
  );
  await answer('Got it');
  await answer('Missed');
  await screen.findByRole('heading', { name: /keeps slipping/ });
  await act(async () => fail(new Error('offline')));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('shuffles every pass and does not repeat the last card first', async () => {
  const saved: Pass[] = [];
  vi.mocked(Math.random).mockReturnValue(0);
  open({ ...deck, cards: cards(4) }, (pass) => Boolean(saved.push(pass)));
  for (let pass = 0; pass < 3; pass += 1) {
    if (pass)
      fireEvent.click(await screen.findByRole('button', { name: 'Try Again' }));
    for (let card = 0; card < 4; card += 1) await answer('Got it');
  }
  await waitFor(() => expect(saved).toHaveLength(3));
  const orders = saved.map(({ attempts }) =>
    attempts.map(({ characterId }) => characterId),
  );
  const listed = cards(4).map(({ characterId }) => characterId);
  expect(orders[0]).not.toEqual(listed);
  expect(orders[1]).not.toEqual(orders[0]);
  for (const [index, order] of orders.entries()) {
    expect([...order].sort()).toEqual(listed);
    if (index) expect(order[0]).not.toBe(orders[index - 1]!.at(-1));
  }
});

it('leaves without saving when nothing was answered', async () => {
  const save = vi.fn(() => true);
  const { onExit } = open(deck, save);
  fireEvent.click(await screen.findByRole('button', { name: /Tap to Reveal/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }));
  expect(onExit).toHaveBeenCalledOnce();
  await Promise.resolve();
  expect(save).not.toHaveBeenCalled();
});

const struggling = (learned = true) => ({
  ...deck,
  cards: deck.cards.map((card, index) => ({
    ...card,
    learned,
    recent: index ? [] : ['missed', 'got_it', 'missed'],
  })),
});

it('asks on the third miss, saves the choice at once, and starts a new count', async () => {
  const saved: Pass[] = [];
  const { onExit } = open(struggling(), (pass) => Boolean(saved.push(pass)));
  await answer('Missed');
  const heading = await screen.findByRole('heading', {
    name: /keeps slipping/,
  });
  expect(document.activeElement).toBe(heading);
  expect(saved).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Keep Practicing' }));
  await answer('Got it');
  expect(saved[0]!.attempts).toEqual([
    { characterId: '车', result: 'missed', decision: 'keep_practicing' },
  ]);
  for (let pass = 0; pass < 2; pass += 1) {
    fireEvent.click(await screen.findByRole('button', { name: 'Try Again' }));
    await answer('Missed');
    expect(screen.queryByRole('heading', { name: /keeps/ })).toBeNull();
    await answer('Got it');
  }
  fireEvent.click(await screen.findByRole('button', { name: 'Try Again' }));
  await answer('Missed');
  expect(await screen.findByRole('heading', { name: /keeps/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }));
  expect(onExit).toHaveBeenCalledOnce();
  await waitFor(() => expect(saved).toHaveLength(5));
  expect(saved[4]!.attempts).toEqual([{ characterId: '车', result: 'missed' }]);
});

it('keeps the prompt and the same choice when saving fails', async () => {
  const tried: Pass[] = [];
  open(struggling(), (pass) => tried.push(pass) > 1);
  await answer('Missed');
  fireEvent.click(
    await screen.findByRole('button', { name: 'Send back to To-Learn' }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  expect(tried).toHaveLength(0);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Send back to To-Learn' }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Send back' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Keep Practicing' })).toBeNull();
  fireEvent.click(
    screen.getByRole('button', { name: 'Send back to To-Learn' }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Send back' }));
  await screen.findByText('Card 2 of 2');
  expect(tried).toHaveLength(2);
  expect(tried[1]).toEqual(tried[0]);
});

it('does not ask about a character that is already back in To-Learn', async () => {
  open(struggling(false));
  await answer('Missed');
  expect(await screen.findByText('Card 2 of 2')).toBeTruthy();
});
