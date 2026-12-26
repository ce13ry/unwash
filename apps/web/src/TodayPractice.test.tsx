import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TodayPractice } from './TodayPractice';

type Pass = {
  operationId: string;
  attempts: { characterId: string; result: string; decision?: string }[];
};

afterEach(() => {
  cleanup();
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
    <TodayPractice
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
  lessonId: 'lesson',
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
  ['sunday', /no new characters on Sunday/],
  ['empty', /no new characters to practice today/],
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
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Keep Practicing' })).toBeNull();
  fireEvent.click(
    screen.getByRole('button', { name: 'Send back to To-Learn' }),
  );
  await screen.findByText('Card 2 of 2');
  expect(tried).toHaveLength(2);
  expect(tried[1]).toEqual(tried[0]);
});

it('does not ask about a character that is already back in To-Learn', async () => {
  open(struggling(false));
  await answer('Missed');
  expect(await screen.findByText('Card 2 of 2')).toBeTruthy();
});
