import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TodayPractice } from './TodayPractice';

type Pass = { operationId: string; attempts: { result: string }[] };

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
