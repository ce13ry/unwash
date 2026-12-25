import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  compileFiles,
  compileRelease,
  releaseDiff,
  sha256,
  verifyLocalMedia,
} from '../scripts/curriculum/compile';
import { pronunciationFor } from '../scripts/curriculum/pronunciation';
import {
  fileNames,
  levelsSchema,
  releaseFilesSchema,
  tracksSchema,
} from '../scripts/curriculum/schemas';

const root = new URL('../../../curriculum/', import.meta.url);
const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const tracks = tracksSchema.parse(read('tracks.json'));
const levels = levelsSchema.parse(read('levels.json'));
const draft = () => {
  const files = releaseFilesSchema.parse(
    Object.fromEntries(
      fileNames.map((name) => [
        name,
        read(`releases/mandarin-traditional/s04-transit-v1/${name}.json`),
      ]),
    ),
  );
  files.audio = [];
  for (const reading of files.readings) reading.audioId = null;
  return files;
};

describe('curriculum authoring', () => {
  it.each(tracks.map((track) => track.code))(
    'compiles the full approved %s walkthrough',
    async (track) => {
      const release = await compileRelease(
        fileURLToPath(root),
        fileURLToPath(new URL(`releases/${track}/s04-transit-v1/`, root)),
      );
      expect(
        release.snapshot.week?.weekdays.map((day) => day.characterIds.length),
      ).toEqual([5, 5, 5, 5, 5, 5]);
      expect(
        new Set(release.snapshot.week?.sunday.expectedCharacterIds).size,
      ).toBe(30);
      expect(release.snapshot.placement).toHaveLength(5);
      expect(release.pending).toEqual([]);
      expect(
        release.snapshot.characters.every(
          (row) => row.coverage.status === 'verified',
        ),
      ).toBe(true);
      await expect(
        verifyLocalMedia(release, fileURLToPath(new URL('media/', root))),
      ).resolves.toBeUndefined();
    },
  );

  it('exports strict structural schemas and checks notation separately', () => {
    for (const schema of Object.values(releaseFilesSchema.shape)) {
      expect(z.toJSONSchema(schema).$schema).toBe(
        'https://json-schema.org/draft/2020-12/schema',
      );
    }
    expect(pronunciationFor('lü3 wo3 de5 hang2 xing2')).toEqual({
      pinyin: 'lǚ wǒ de háng xíng',
      zhuyin: 'ㄌㄩˇ ㄨㄛˇ ˙ㄉㄜ ㄏㄤˊ ㄒㄧㄥˊ',
    });
    expect(() => pronunciationFor('foong3')).toThrow(
      'Unsupported Mandarin syllable',
    );
  });

  it('flags the publication rights for an original contribution pending review', () => {
    const files = draft();
    const original = files.sources.find(
      (source) => source.id === 'unwash-s04-original-draft',
    )!;
    original.rights = {
      status: 'pending',
      permittedUse: 'Workspace review only.',
    };
    expect(compileFiles(tracks, levels, files).pending).toContainEqual(
      expect.stringContaining('Rights clearance for unwash-s04-original-draft'),
    );
  });

  it('reproduces snapshot and report hashes after reordering nonsemantic entity arrays', () => {
    const files = draft();
    const first = compileFiles(tracks, levels, files);
    files.characters.reverse();
    files.release.files.reverse();
    files.sentences.reverse();
    expect(releaseDiff(compileFiles(tracks, levels, files))).toEqual(
      releaseDiff(first),
    );
  });

  it('rejects the wrong parent and reports exact field edits against the reviewed parent', () => {
    const files = draft();
    const parent = compileFiles(tracks, levels, files);
    files.release.parent = {
      releaseId: files.release.releaseId,
      hash: parent.hash,
    };
    files.release.releaseId = '019b54a0-2000-7000-8000-000000000499';
    files.release.version = 's04-transit-v2';
    const character = files.characters[0]!;
    character.gloss = 'vehicle; transport';
    const next = compileFiles(tracks, levels, files);
    expect(() => releaseDiff(next)).toThrow('same-track parent');
    expect(releaseDiff(next, parent).changes).toContainEqual({
      kind: 'characters',
      id: character.id,
      action: 'edit',
      fields: [
        { path: 'gloss', before: 'vehicle', after: 'vehicle; transport' },
      ],
    });
  });

  it('rejects duplicate IDs, dangling prerequisites, wrong-track levels, and wrong reading ownership', () => {
    const files = draft();
    const repeated = files.characters[0]!;
    files.characters.push({ ...repeated });
    repeated.prerequisiteIds = ['unknown-ref'];
    repeated.level = 'only-in-simplified';
    repeated.primaryReadingId = files.readings[1]!.id;
    const scopedLevels = [
      ...levels,
      {
        code: 'only-in-simplified',
        ordinal: 3,
        trackCode: 'mandarin-simplified',
        label: 'HSK 3',
        hskBand: '3',
      },
    ] satisfies typeof levels;
    expect(() => compileFiles(tracks, scopedLevels, files)).toThrow(
      /Duplicate identifier[\s\S]*Invalid prerequisite[\s\S]*must belong[\s\S]*Unknown same-track level/,
    );
  });

  it('rejects cyclic prerequisites even when the fixture marks both characters already known', () => {
    const files = draft();
    const [left, right] = files.characters.slice(30);
    left!.prerequisiteIds = [right!.id];
    right!.prerequisiteIds = [left!.id];
    expect(() => compileFiles(tracks, levels, files)).toThrow(
      'Cyclic or unresolved prerequisites',
    );
  });

  it('accepts repeated supplementary Han and rejects invalid bounds, punctuation and non-NFC', () => {
    const files = draft();
    const row = files.characters.find((character) => character.glyph === '車')!;
    const old = row.glyph;
    row.glyph = '𠮷';
    for (const compound of files.compounds)
      compound.text = compound.text.replaceAll(old, row.glyph);
    for (const sentence of files.sentences) {
      sentence.text = sentence.text.replaceAll(old, row.glyph);
      for (const span of sentence.spans)
        if (span.surface === old) span.surface = row.glyph;
    }
    const sentence = files.sentences[0]!;
    const span = sentence.spans[0]!;
    sentence.text = '𠮷，𠮷。';
    sentence.spans = [
      { ...span, start: 0, end: 1 },
      { ...span, start: 2, end: 3 },
    ];
    expect(() => compileFiles(tracks, levels, files)).not.toThrow();
    sentence.spans[1]!.start = 1;
    expect(() => compileFiles(tracks, levels, files)).toThrow(
      /non-overlapping[\s\S]*Uncovered Han/,
    );
    sentence.text = '𠮷e\u0301';
    expect(() => compileFiles(tracks, levels, files)).toThrow(
      'well-formed NFC',
    );
  });

  it('flags unapproved audio and rejects approval of a different use or object key', () => {
    const files = draft();
    const reading = files.readings[0]!;
    const id = 'a'.repeat(64);
    reading.audioId = id;
    const asset = {
      id,
      key: `pronunciation/sha256/${id}.mp3`,
      bytes: 500,
      mimeType: 'audio/mpeg',
      durationMs: 250,
      source: 'tts',
      providerOrSpeaker: 'example',
      voiceVersion: 'test',
      modelVersion: 'unknown',
      locale: 'cmn-CN',
      targetText: '車',
      numbered: reading.numbered,
      prompt: '車',
      inputFingerprint: 'f'.repeat(64),
      sourceId: reading.sourceId,
      review: { status: 'pending' },
    } satisfies (typeof files.audio)[number];
    files.audio.push(asset);
    expect(compileFiles(tracks, levels, files).pending.join('\n')).toContain(
      'Asset requires approval',
    );
    files.audio[0]!.review = {
      status: 'approved',
      reviewer: 'test-reviewer',
      reviewedAt: '2026-12-24T00:00:00Z',
      uses: [{ kind: 'reading', id: files.readings[1]!.id }],
    };
    files.audio[0]!.key = 'pronunciation/sha256/another.mp3';
    expect(() => compileFiles(tracks, levels, files)).toThrow(
      /Object key[\s\S]*approval does not cover/i,
    );
  });

  it('verifies the selected bytes against the manifest hash', async () => {
    const files = draft();
    const row = files.readings[0]!;
    const bytes = Buffer.from('synthetic test object');
    const id = sha256(bytes);
    row.audioId = id;
    const key = `pronunciation/sha256/${id}.mp3`;
    files.audio.push({
      id,
      key,
      bytes: bytes.length,
      mimeType: 'audio/mpeg',
      durationMs: 250,
      source: 'tts',
      providerOrSpeaker: 'example',
      voiceVersion: 'test',
      modelVersion: 'unknown',
      locale: 'cmn-CN',
      targetText: '車',
      numbered: row.numbered,
      prompt: '車',
      inputFingerprint: 'f'.repeat(64),
      sourceId: row.sourceId,
      review: {
        status: 'approved',
        reviewer: 'test-reviewer',
        reviewedAt: '2026-12-24T00:00:00Z',
        uses: [{ kind: 'reading', id: row.id }],
      },
    });
    const release = compileFiles(tracks, levels, files);
    const directory = mkdtempSync(join(tmpdir(), 'unwash-s04-media-'));
    try {
      const path = join(directory, key);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
      await expect(
        verifyLocalMedia(release, directory),
      ).resolves.toBeUndefined();
      bytes[0] = 0;
      writeFileSync(path, bytes);
      await expect(verifyLocalMedia(release, directory)).rejects.toThrow(
        'SHA-256',
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
