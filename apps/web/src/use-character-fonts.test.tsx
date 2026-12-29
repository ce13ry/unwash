import {
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AllPractice } from './AllPractice';
import { LessonSession, type LessonSessionData } from './LessonSession';
import { useCharacterFonts } from './use-character-fonts';
import { WeekPractice } from './WeekPractice';

const load = vi.fn<(font: string, text: string) => Promise<FontFace[]>>(
  async () => [],
);
const loaded = () => load.mock.calls.map(([, text]) => text).join('');

beforeEach(() => {
  load.mockClear();
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fonts');
});

const glyphs = [...'一二三四五六七八九十百千'];
const cards = glyphs.map((glyph) => ({
  characterId: glyph,
  glyph,
  gloss: 'meaning',
  pinyin: 'yī',
  zhuyin: 'ㄧ',
  audioKey: null,
  learned: false,
  recent: [],
}));
const getToken = async () => 'token';

function stubDeck(deck: object) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ result: { data: deck } }),
    })),
  );
}

it('loads the Simplified font again only when the characters change', () => {
  const { rerender } = renderHook(
    ({ text }) => useCharacterFonts(text, 'mandarin-simplified'),
    { initialProps: { text: '你好' } },
  );
  rerender({ text: '你好' });
  expect(load).toHaveBeenCalledExactlyOnceWith('1em "Noto Serif SC"', '你好');
  rerender({ text: '好' });
  expect(load).toHaveBeenCalledTimes(2);
});

it('loads nothing without characters or a track', () => {
  renderHook(() => useCharacterFonts('', 'mandarin-simplified'));
  renderHook(() => useCharacterFonts('學', undefined));
  expect(load).not.toHaveBeenCalled();
});

it('loads the Traditional font for Traditional characters', async () => {
  renderHook(() => useCharacterFonts('學', 'mandarin-traditional'));
  await waitFor(() =>
    expect(load).toHaveBeenCalledExactlyOnceWith('1em "Noto Serif TC"', '學'),
  );
});

it('ignores a failed load and a browser without the font API', async () => {
  load.mockRejectedValueOnce(new Error('offline'));
  renderHook(() => useCharacterFonts('你', 'mandarin-simplified'));
  await Promise.resolve();
  Reflect.deleteProperty(document, 'fonts');
  renderHook(() => useCharacterFonts('好', 'mandarin-simplified'));
});

it.each([
  [
    'This Week’s Flashcards',
    <WeekPractice
      key="week"
      getToken={getToken}
      onExit={vi.fn()}
      onOpenLesson={vi.fn()}
      onOpenAll={vi.fn()}
    />,
  ],
  [
    'All Flashcards practice',
    <AllPractice
      key="all"
      getToken={getToken}
      onExit={vi.fn()}
      onSendBack={vi.fn()}
    />,
  ],
])('%s loads the next ten characters', async (_name, screenUnderTest) => {
  stubDeck({
    action: 'deck',
    week: '2026-03-02',
    track: 'mandarin-simplified',
    pronunciation: 'pinyin',
    cards,
  });
  render(screenUnderTest);
  await screen.findByRole('button', { name: /Tap to Reveal/ });
  // The load starts in an effect, which can run just after the card appears.
  await waitFor(() => expect(loaded()).toBe(glyphs.slice(0, 10).join('')));
});

it('a lesson loads the characters of every section', () => {
  const card = { ...cards[0]!, compounds: [] };
  render(
    <LessonSession
      initial={
        {
          action: 'lesson',
          lesson: {
            id: 'lesson',
            localDate: '2026-03-02',
            completed: false,
            section: 'warmup',
            revision: null,
          },
          items: [],
          warmup: [{ ...card, glyph: '猫', requeued: false }],
          teaching: [
            {
              ...card,
              glyph: '学',
              compounds: [
                {
                  id: 'word',
                  text: '学校',
                  gloss: null,
                  pinyin: '',
                  zhuyin: '',
                },
              ],
            },
          ],
          review: [{ ...card, glyph: '脑' }],
          reading: [{ id: 'sentence', text: '银梦。', spans: [] }],
          summary: null,
          achievementPending: false,
          track: 'mandarin-simplified',
          pronunciation: 'pinyin',
        } satisfies LessonSessionData
      }
      getToken={getToken}
      onExit={vi.fn()}
      onDirty={vi.fn()}
    />,
  );
  for (const glyph of '猫学校脑银梦') expect(loaded()).toContain(glyph);
});
