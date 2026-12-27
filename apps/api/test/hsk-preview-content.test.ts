import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { chooseLessonSentences } from '../scripts/curriculum/hsk-lesson-sentences';
import {
  attachSyllableAudio,
  syllableFile,
} from '../scripts/curriculum/hsk-syllable-audio';

type Characters = Parameters<typeof chooseLessonSentences>[1];

const wan3 = fileURLToPath(
  new URL(
    '../../../curriculum/media/pronunciation/sha256/eb466427e3492881a4b27ef557ad90de58ea3067baf071fadb15b0813dad9128.mp3',
    import.meta.url,
  ),
);

it('matches ü spellings and leaves neutral tones silent', () => {
  const files = new Set([
    'cmn-jv4.mp3',
    'cmn-lv4.mp3',
    'cmn-lu4.mp3',
    'cmn-qu4.mp3',
    'cmn-ba5.mp3',
  ]);
  expect(syllableFile('ju4', files)).toBe('cmn-jv4.mp3');
  expect(syllableFile('lü4', files)).toBe('cmn-lv4.mp3');
  expect(syllableFile('lu4', files)).toBe('cmn-lu4.mp3');
  expect(syllableFile('qu4', files)).toBe('cmn-qu4.mp3');
  expect(syllableFile('ba5', files)).toBeUndefined();
  expect(syllableFile('nu4', files)).toBeUndefined();
});

it('plays Wei Gao first, then Audio-CMN, and passes over rejected clips', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'unwash-clips-'));
  try {
    const recording = await readFile(wan3);
    await writeFile(join(directory, 'cmn-wan3.mp3'), recording);
    // Bytes after the last frame change the hash but not the sound.
    await writeFile(
      join(directory, 'wei-gao-wan3.mp3'),
      Buffer.concat([recording, Buffer.from('title')]),
    );
    const manifest = join(directory, 'wei-gao.json');
    await writeFile(
      manifest,
      JSON.stringify([
        {
          file: 'wei-gao-wan3.mp3',
          numbered: 'wan3',
          spoken: '晚',
          originLocator: 'wan3_晚.flac',
          originalSha256: 'a'.repeat(64),
          processing: 'none',
        },
      ]),
    );
    const reading = (id: string, numbered: string) => ({
      id,
      characterId: id,
      sense: id,
      numbered,
      pinyin: numbered,
      zhuyin: numbered,
      audioId: null,
      sourceId: 'fixture',
    });
    const readings = [
      reading('bowl', 'wan3'),
      reading('late', 'wan3'),
      reading('ne', 'ne5'),
    ];
    const attach = (decisions = {}) =>
      attachSyllableAudio(directory, readings, [], decisions);
    const reject = (id: string) => ({
      [id]: {
        status: 'rejected' as const,
        reviewer: 'fixture',
        reviewedAt: '2026-12-26T00:00:00Z',
        reason: 'Wrong tone',
      },
    });

    const preferred = await attach();
    const [first] = preferred.audio;
    expect(preferred.audio).toHaveLength(1);
    expect(first).toMatchObject({
      durationMs: 1344,
      numbered: 'wan3',
      prompt: '晚',
      providerOrSpeaker: 'wei-gao',
      review: { status: 'pending' },
    });
    expect(preferred.readings.map(({ audioId }) => audioId)).toEqual([
      first!.id,
      first!.id,
      null,
    ]);

    const next = await attach(reject(first!.id));
    const second = next.audio.find(({ id }) => id !== first!.id)!;
    expect(second.providerOrSpeaker).toBe('chen-wang');
    expect(next.readings[0]!.audioId).toBe(second.id);

    const none = await attach({ ...reject(first!.id), ...reject(second.id) });
    expect(none.readings[0]!.audioId).toBeNull();
  } finally {
    await rm(directory, { recursive: true });
  }
});

it('prefers sentences with one taught character and unused fillers below it', () => {
  const characters = new Map(
    Object.entries({
      我: 1,
      们: 1,
      在: 1,
      等: 2,
      到: 2,
      找: 2,
      护: 3,
      伞: 3,
    }).map(([glyph, level]) => [glyph, { id: glyph, level: 'hsk-' + level }]),
  ) as unknown as Characters;
  const choose = (texts: string[], clear = true) =>
    chooseLessonSentences(
      texts.map((text, index) => ({ id: 'line-' + index, text })),
      characters,
      () => (clear ? 'reading' : undefined),
    ).map(({ text }) => text);
  expect(
    choose([
      '我们在我伞。',
      '我们等到伞。',
      '我们在等伞。',
      '我们在找伞。',
      '我们等护伞。',
      '我们在伞书。',
      '我伞。',
    ]),
  ).toEqual(['我们等到伞。', '我们在找伞。', '我们等护伞。']);
  expect(choose(['我们等到伞。'], false)).toEqual([]);
});
