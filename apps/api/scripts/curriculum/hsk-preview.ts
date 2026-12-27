import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { z } from 'zod';
import {
  hskEstimateOptions,
  hskPreviewPlacement,
} from '../../src/placement-rubric';
import { compileFiles, compileRelease, sha256 } from './compile';
import {
  adaptivePlacementSource,
  buildAdaptivePlacement,
} from './hsk-placement-content';
import { pronunciationFor } from './pronunciation';
import {
  buildLessonSentences,
  lessonSentence,
  lessonSentenceSource,
} from './hsk-lesson-sentences';
import { commonWords } from '../../src/common-words';
import { characterGlosses } from './hsk-character-glosses';
import {
  correctedWords,
  everydayWords,
  hiddenWords,
  primaryReadings,
} from './hsk-word-review';
import {
  starterSentences,
  starterSentenceSource,
} from './hsk-starter-sentences';
import {
  attachSyllableAudio,
  readListeningDecisions,
} from './hsk-syllable-audio';
import {
  buildHskMilestones,
  hskMilestoneSource,
} from './hsk-milestone-content';
import { levelsSchema, tracksSchema } from './schemas';

const dictionarySource = 'cc-cedict-hsk-preview';
export const currentHskPreview = 'hsk-1-6-preview-v2';
export const earlierHskPreview = 'hsk-1-6-preview-v1';
const syllabusSource = 'hsk-3-2025-11';
const inventorySchema = z.strictObject({
  sha256: z.string(),
  levels: z.record(
    z.string(),
    z.array(z.string().regex(/^\p{Unified_Ideograph}$/u)),
  ),
});
type Word = { text: string; tones: string[]; gloss: string; score: number };
/** Words shown on each generated teaching card. */
const wordsPerCard = 4;
const ordinary = /^[^()]+$/;
const avoid =
  /^(surname |variant of |old variant |archaic variant |used in |see |abbr\. for |CL:|also pr|Taiwan pr|colloquial pr)|[|[]/i;
const manualExamples: Word[] = [
  {
    text: '您好',
    tones: ['nin2', 'hao3'],
    gloss: 'hello (polite)',
    score: 1e9,
  },
  { text: '嗯嗯', tones: ['en4', 'en4'], gloss: 'mm-hm', score: 1e9 },
  { text: '哦哦', tones: ['o4', 'o4'], gloss: 'oh, I see', score: 1e9 },
  { text: '一艘', tones: ['yi4', 'sou1'], gloss: 'one (ship)', score: 1e9 },
];

/** 一 and 不 change tone in speech, except where 一 counts or orders. */
function spokenTones(text: string, tones: string[]) {
  const glyphs = [...text];
  return tones.map((tone, index) => {
    const next = tones[index + 1];
    if (!next) return tone;
    if (tone === 'bu4' && glyphs[index] === '不')
      return next.endsWith('4') ? 'bu2' : tone;
    if (
      tone !== 'yi1' ||
      glyphs[index] !== '一' ||
      /[第十初]/u.test(glyphs[index - 1] ?? '') ||
      /[月日号级一二三]/u.test(glyphs[index + 1]!)
    )
      return tone;
    return next.endsWith('4') ? 'yi2' : 'yi4';
  });
}

/** Drops the dictionary's own shorthand. */
const plainGloss = (gloss: string) =>
  gloss
    .replace(/^\([^()]*\) (?=\S)/u, '')
    .replace(/^to (?=[a-z])/u, '')
    .replace(/\bsb\b/gu, 'someone')
    .replace(/\bsth\b/gu, 'something');

/** An unstressed syllable still belongs on the card for its full tone. */
const sameSyllable = (tone: string, taught: string) =>
  tone === taught ||
  (tone.endsWith('5') && tone.slice(0, -1) === taught.slice(0, -1));

const reviewScore = 1e8;
const reviewedWords = new Map(
  [
    ...correctedWords.map((word) => ({ ...word, everyday: false })),
    ...everydayWords.map((word) => ({ ...word, everyday: true })),
    ...[...commonWords.values()].flat().map(({ text, numbered, gloss }) => ({
      text,
      gloss,
      tones: numbered.split(' '),
      everyday: true,
    })),
  ].map((word) => [word.text, word]),
);

/** Counts how often each character appears across the words that use it. */
function characterUses(frequencyData: string) {
  const uses = new Map<string, number>();
  for (const line of frequencyData.split(/\r?\n/u)) {
    const [word, frequency] = line.split(' ');
    if (word && frequency)
      for (const glyph of word)
        uses.set(glyph, (uses.get(glyph) ?? 0) + Number(frequency));
  }
  return uses;
}

function dictionaryWords(
  data: string,
  frequencyData: string,
  scope: ReadonlyMap<string, number>,
  reviewed: boolean,
) {
  const frequencies = new Map<string, number>();
  for (const line of frequencyData.split(/\r?\n/u)) {
    const [word, frequency] = line.split(' ');
    if (word && frequency) frequencies.set(word, Number(frequency));
  }
  const knownTones = new Map<string, boolean>();
  const supported = (tone: string) => {
    const cached = knownTones.get(tone);
    if (cached !== undefined) return cached;
    try {
      pronunciationFor(tone);
      knownTones.set(tone, true);
    } catch {
      knownTones.set(tone, false);
    }
    return knownTones.get(tone)!;
  };
  const words = new Map<string, Word[]>();
  const added = new Set<string>();
  function review(text: string, tones?: string[]) {
    const word = reviewedWords.get(text);
    const reading = word?.tones ?? tones;
    if (!word || !reading || added.has(text)) return;
    added.add(text);
    add({
      text,
      tones: spokenTones(text, reading),
      gloss: word.gloss,
      score: (word.everyday ? reviewScore : 0) + (frequencies.get(text) ?? 1),
    });
  }
  function add(word: Word) {
    for (const glyph of new Set(word.text)) {
      const entries = words.get(glyph) ?? [];
      entries.push(word);
      words.set(glyph, entries);
    }
  }
  for (const line of data.split(/\r?\n/u)) {
    const match = /^\S+ (\S+) \[([^\]]+)\] \/(.+)\/$/u.exec(line);
    if (!match) continue;
    const text = match[1]!;
    const numbered = match[2]!;
    const definitions = match[3]!;
    const glyphs = [...text];
    if (glyphs.length > 5 || glyphs.some((glyph) => !scope.has(glyph)))
      continue;
    const tones = numbered.toLowerCase().replaceAll('u:', 'ü').split(' ');
    if (tones.length !== glyphs.length || !tones.every(supported)) continue;
    if (reviewed) {
      if (hiddenWords.has(text)) continue;
      if (reviewedWords.has(text)) {
        review(text, tones);
        continue;
      }
    }
    const meanings = definitions.split('/').filter((item) => !avoid.test(item));
    const gloss = (
      meanings.find((item) => ordinary.test(item) && item.length <= 90) ??
      meanings.find((item) => item.length <= 90)
    )?.normalize('NFC');
    if (!gloss) continue;
    const score =
      (frequencies.get(text) ?? 0) / (/[A-Z]/u.test(numbered) ? 12 : 1);
    add({
      text,
      tones: reviewed ? spokenTones(text, tones) : tones,
      gloss: reviewed ? plainGloss(gloss) : gloss,
      score,
    });
  }
  if (reviewed)
    for (const [text, { tones }] of reviewedWords)
      if ([...text].every((glyph) => scope.has(glyph))) review(text, tones);
  for (const example of manualExamples) add(example);
  for (const entries of words.values())
    entries.sort(
      (a, b) => b.score - a.score || a.tones.length - b.tones.length,
    );
  return words;
}

/**
 * Reads a character as part of the longest dictionary word around it. Returns
 * nothing when it stands alone and could be read in more than one way.
 */
function contextualReading(
  words: ReadonlyMap<string, Word[]>,
  characters: ReadonlyMap<string, { id: string; primaryReadingId: string }>,
  readings: ReadonlyMap<string, { id: string }>,
) {
  const byText = new Map<string, Word>();
  const alone = new Map<string, Set<string>>();
  // Entries are sorted, so the most common reading of a word comes first.
  for (const [glyph, entries] of words)
    for (const word of entries) {
      if (!byText.has(word.text)) byText.set(word.text, word);
      if (word.text === glyph)
        alone.set(glyph, (alone.get(glyph) ?? new Set()).add(word.tones[0]!));
    }
  return (points: string[], index: number) => {
    const glyph = points[index]!;
    const { id, primaryReadingId } = characters.get(glyph)!;
    for (let length = 5; length > 1; length -= 1)
      for (
        let start = Math.max(0, index - length + 1);
        start <= index;
        start += 1
      ) {
        const word = byText.get(points.slice(start, start + length).join(''));
        if (word?.tones.length === length)
          return readings.get(id + '/' + word.tones[index - start]!)?.id;
      }
    return (alone.get(glyph)?.size ?? 0) > 1 ? undefined : primaryReadingId;
  };
}

export function hskPreviewSources(environment: NodeJS.ProcessEnv) {
  const inventory = environment.UNWASH_HSK_INVENTORY;
  const dictionary = environment.UNWASH_HSK_DICTIONARY;
  const frequency = environment.UNWASH_HSK_FREQUENCY;
  if (inventory && dictionary && frequency)
    return {
      inventory,
      dictionary,
      frequency,
      sentences: environment.UNWASH_HSK_SENTENCES || undefined,
      audio: environment.UNWASH_HSK_AUDIO || undefined,
      reviews: environment.UNWASH_HSK_AUDIO_REVIEWS || undefined,
    };
  if (inventory || dictionary || frequency)
    throw new Error('Set all three HSK preview source paths.');
}

export async function compileHskPreview(
  root: string,
  paths: NonNullable<ReturnType<typeof hskPreviewSources>>,
  version:
    typeof currentHskPreview | typeof earlierHskPreview = currentHskPreview,
) {
  const base = await compileRelease(
    root,
    join(root, 'releases', 'mandarin-simplified', 'reading-goals-preview-v1'),
  );
  const [
    inventoryText,
    dictionaryBytes,
    frequencyText,
    editionText,
    levels,
    tracks,
  ] = await Promise.all([
    readFile(paths.inventory, 'utf8'),
    readFile(paths.dictionary),
    readFile(paths.frequency, 'utf8'),
    readFile(join(root, 'hsk-3-reading-edition.json'), 'utf8'),
    readFile(join(root, 'levels.json'), 'utf8').then((json) =>
      levelsSchema.parse(JSON.parse(json)),
    ),
    readFile(join(root, 'tracks.json'), 'utf8').then((json) =>
      tracksSchema.parse(JSON.parse(json)),
    ),
  ]);
  const edition = z
    .object({
      sha256: z.string(),
      levels: z.array(
        z.object({
          level: z.number(),
          required: z.number(),
          firstPdfPage: z.number(),
          lastPdfPage: z.number(),
        }),
      ),
    })
    .parse(JSON.parse(editionText));
  const inventory = inventorySchema.parse(JSON.parse(inventoryText));
  if (
    inventory.sha256 !== edition.sha256 ||
    Object.keys(inventory.levels).length !== edition.levels.length ||
    edition.levels.some(
      ({ level, required }) => inventory.levels[level]?.length !== required,
    )
  )
    throw new Error(
      'Use the inventory extracted from the pinned HSK syllabus.',
    );
  const scope = new Map<string, number>();
  for (const { level } of edition.levels)
    for (const glyph of inventory.levels[level]!) {
      if (scope.has(glyph))
        throw new Error('Duplicate HSK inventory glyph: ' + glyph);
      scope.set(glyph, level);
    }

  const dictionary = gunzipSync(dictionaryBytes).toString('utf8');
  const dictionaryDate = /^#! date=(\d{4}-\d{2}-\d{2})T/mu.exec(
    dictionary,
  )?.[1];
  if (
    !dictionaryDate ||
    !dictionary.includes(
      '#! license=https://creativecommons.org/licenses/by-sa/4.0/',
    )
  )
    throw new Error('Use the dated CC BY-SA 4.0 text download from MDBG.');
  const reviewed = version === currentHskPreview;
  const words = dictionaryWords(dictionary, frequencyText, scope, reviewed);
  const files = base.snapshot;
  const newLevels = levels.filter(
    ({ trackCode }) => trackCode === files.release.trackCode,
  );
  const characters = new Map(files.characters.map((row) => [row.glyph, row]));
  const readings = new Map(
    files.readings.map((row) => [row.characterId + '/' + row.numbered, row]),
  );
  const examples = new Map<string, Word>();
  let rank = Math.max(...files.characters.map((row) => row.rank));
  const uses = reviewed ? characterUses(frequencyText) : new Map();
  for (const { level, firstPdfPage, lastPdfPage } of edition.levels) {
    // The syllabus lists characters by pronunciation. Teach the most used first.
    const teachingOrder = [...inventory.levels[level]!].sort(
      (a, b) => (uses.get(b) ?? 0) - (uses.get(a) ?? 0),
    );
    for (const glyph of teachingOrder) {
      const code = 'hsk-' + level;
      const existing = characters.get(glyph);
      if (existing) {
        if (existing.level !== code)
          throw new Error(
            'Existing character has a different syllabus level: ' + glyph,
          );
        continue;
      }
      const choices = words.get(glyph) ?? [];
      const alone = choices.flatMap(({ tones }) =>
        tones.length === 1 ? tones : [],
      );
      // 字 is zì even though 名字 weakens it, while 们 is always neutral.
      const hasFullTone =
        alone.length > 0 && alone.every((tone) => !tone.endsWith('5'));
      const inWords = choices.filter(({ tones }) => tones.length > 1);
      const fullTone = inWords.filter(
        ({ text, tones }) => !tones[[...text].indexOf(glyph)]!.endsWith('5'),
      );
      const eligible = hasFullTone && fullTone.length ? fullTone : inWords;
      const familiar = (candidates: Word[]) =>
        candidates.find(
          ({ text, score }) =>
            score > 0 && [...text].every((part) => scope.get(part)! <= level),
        ) ?? candidates[0];
      const toneIn = (word: Word) => word.tones[[...word.text].indexOf(glyph)]!;
      let word = familiar(eligible);
      const numbered =
        (reviewed && primaryReadings.get(glyph)) || (word && toneIn(word));
      if (reviewed && numbered)
        word = familiar(
          inWords.filter((other) => sameSyllable(toneIn(other), numbered)),
        );
      if (!word || !numbered)
        throw new Error('No preview example found for ' + glyph);
      const id = 'han-' + glyph.codePointAt(0)!.toString(16);
      const sense =
        ((reviewed && characterGlosses.get(glyph)) ||
          choices.find(
            ({ tones }) => tones.length === 1 && tones[0] === numbered,
          )?.gloss) ??
        `in ${word.text} (${word.gloss})`.normalize('NFC');
      const reading = {
        id: id + '-primary',
        characterId: id,
        sense,
        numbered,
        ...pronunciationFor(numbered),
        audioId: null,
        sourceId: dictionarySource,
      };
      characters.set(glyph, {
        id,
        glyph,
        level: code,
        gloss: sense,
        rank: ++rank,
        rationale: 'Recognize this character in a familiar spoken word.',
        prerequisiteIds: [],
        primaryReadingId: reading.id,
        sourceId: dictionarySource,
        coverage: {
          status: 'verified',
          sourceId: syllabusSource,
          locator: `Reading characters, HSK ${level}, PDF pp. ${firstPdfPage}–${lastPdfPage}`,
          type: 'character',
          hskBand: newLevels.find(({ ordinal }) => ordinal === level)!.hskBand,
          correspondence: 'source-form',
        },
      });
      readings.set(id + '/' + numbered, reading);
      examples.set(glyph, word);
    }
  }
  const compounds = new Map<string, (typeof files.compounds)[number]>();
  const recognition: typeof files.sentences = [];
  function addCompound(word: Word) {
    const wordId =
      'hsk-word-' +
      sha256(JSON.stringify([word.text, word.tones])).slice(0, 20);
    let compound = compounds.get(wordId);
    if (!compound) {
      const uses = [...word.text].map((part, index) => {
        const linked = characters.get(part)!;
        const numbered = word.tones[index]!;
        const key = linked.id + '/' + numbered;
        const existing = readings.get(key);
        if (existing) return { characterId: linked.id, readingId: existing.id };
        const id = linked.id + '-' + numbered.replaceAll('ü', 'v');
        readings.set(key, {
          id,
          characterId: linked.id,
          sense: word.gloss,
          numbered,
          ...pronunciationFor(numbered),
          audioId: null,
          sourceId: dictionarySource,
        });
        return { characterId: linked.id, readingId: id };
      });
      const numbered = word.tones.join(' ');
      compound = {
        id: wordId,
        text: word.text,
        gloss: word.gloss,
        numbered,
        ...pronunciationFor(numbered),
        uses,
        cards: [],
        audioId: null,
        sourceId: dictionarySource,
      };
      compounds.set(wordId, compound);
    }
    return compound;
  }
  const recognized = new Set<string>();
  for (const [glyph, word] of examples) {
    const character = characters.get(glyph)!;
    const compound = addCompound(word);
    if (!recognized.has(compound.id)) {
      recognized.add(compound.id);
      recognition.push({
        id: compound.id,
        text: word.text,
        level:
          'hsk-' + Math.max(...[...word.text].map((part) => scope.get(part)!)),
        purpose: 'recognition',
        prerequisiteIds: [],
        sourceId: dictionarySource,
        spans: compound.uses.map((use, index) => ({
          ...use,
          surface: [...word.text][index]!,
          start: index,
          end: index + 1,
        })),
      });
    }
    compound.cards.push({ characterId: character.id, order: 1 });
    recognition.push({
      id: 'recognize-' + character.id,
      text: glyph,
      level: character.level,
      purpose: 'recognition',
      prerequisiteIds: [],
      sourceId: dictionarySource,
      spans: [
        {
          start: 0,
          end: 1,
          surface: glyph,
          characterId: character.id,
          readingId: character.primaryReadingId,
        },
      ],
    });
  }
  // Further familiar words only reuse readings that the cards above need or
  // neutral tones, so they add no recordings to review.
  for (const [glyph, first] of examples) {
    const character = characters.get(glyph)!;
    const numbered = [...readings.values()].find(
      ({ id }) => id === character.primaryReadingId,
    )!.numbered;
    const extra = words
      .get(glyph)!
      .filter(
        ({ text, tones, score }) =>
          score > 0 &&
          text !== first.text &&
          tones.length > 1 &&
          tones.length < 4 &&
          (reviewed
            ? sameSyllable(tones[[...text].indexOf(glyph)]!, numbered)
            : tones[[...text].indexOf(glyph)] === numbered) &&
          [...text].every(
            (part, index) =>
              (reviewed && tones[index]!.endsWith('5')) ||
              readings.has(characters.get(part)?.id + '/' + tones[index]!),
          ),
      );
    const shown = new Set([first.text]);
    for (const word of extra) {
      if (shown.size === wordsPerCard) break;
      if (shown.has(word.text)) continue;
      shown.add(word.text);
      addCompound(word).cards.push({
        characterId: character.id,
        order: shown.size,
      });
    }
  }
  const adaptive =
    version === currentHskPreview
      ? buildAdaptivePlacement(characters)
      : undefined;
  const readingInContext = contextualReading(words, characters, readings);
  const reached = adaptive
    ? buildHskMilestones(characters, files.milestones, readingInContext)
    : { milestones: files.milestones, sentences: [] };
  const lessonSentences =
    adaptive && paths.sentences
      ? await buildLessonSentences(
          paths.sentences,
          characters,
          readingInContext,
        )
      : [];
  const existingTexts = new Set(
    [...files.sentences, ...lessonSentences].map(({ text }) => text),
  );
  const starters = adaptive
    ? starterSentences
        .filter((text) => !existingTexts.has(text))
        .map((text) =>
          lessonSentence(
            {
              id: 'starter-' + sha256(text).slice(0, 20),
              text,
              sourceId: starterSentenceSource.id,
            },
            characters,
            readingInContext,
          ),
        )
    : [];
  const spoken =
    adaptive && paths.audio
      ? await attachSyllableAudio(
          paths.audio,
          [...readings.values()],
          files.audio,
          await readListeningDecisions(paths.reviews),
        )
      : { readings: [...readings.values()], audio: files.audio };
  return compileFiles(tracks, levels, {
    audio: spoken.audio,
    milestones: reached.milestones,
    week: files.week,
    'legacy-hsk': [
      ...files['legacy-hsk'],
      ...(adaptive ? [] : [2, 3, 4, 5]).map((legacyLevel) => ({
        id: 'legacy-level-' + legacyLevel,
        legacyLevel,
        locator: 'Legacy overview',
        rationale:
          'Self-reported prior result collected without a placement mapping.',
        range: null,
        status: 'unmapped',
        sourceId: 'hsk-legacy-outline',
        scale: 'hsk-legacy-1-6',
      })),
    ],
    release: {
      ...files.release,
      releaseId: adaptive
        ? '01a2b800-0031-706b-bd40-819d31a12300'
        : '01a2b700-0066-7c43-8e45-cfebd6cd13e7',
      version,
      parent: { releaseId: files.release.releaseId, hash: base.hash },
      levelCodes: newLevels.map(({ code }) => code),
      sourceIds: [
        ...files.release.sourceIds,
        dictionarySource,
        ...(adaptive
          ? [adaptivePlacementSource.id, hskMilestoneSource.id]
          : []),
        ...(lessonSentences.length ? [lessonSentenceSource.id] : []),
        ...(starters.length ? [starterSentenceSource.id] : []),
      ],
    },
    sources: [
      ...files.sources,
      ...(adaptive ? [adaptivePlacementSource, hskMilestoneSource] : []),
      ...(lessonSentences.length ? [lessonSentenceSource] : []),
      ...(starters.length ? [starterSentenceSource] : []),
      {
        id: dictionarySource,
        title: 'CC-CEDICT Mandarin learning examples and readings',
        publisher: 'CC-CEDICT contributors, distributed by MDBG',
        version: dictionaryDate + ' · SHA-256 ' + sha256(dictionaryBytes),
        url: 'https://www.mdbg.net/chinese/dictionary?page=cc-cedict',
        attribution:
          'CC-CEDICT contributors and MDBG, CC BY-SA 4.0. Selected and adapted glosses and readings.',
        accessedOn: dictionaryDate,
        rights: {
          status: 'pending',
          permittedUse:
            'Local preview adaptation under CC BY-SA 4.0 with attribution. Review teaching selections before release.',
        },
      },
    ],
    characters: [...characters.values()],
    readings: spoken.readings,
    compounds: [...files.compounds, ...compounds.values()],
    sentences: [
      ...files.sentences,
      ...recognition,
      ...lessonSentences,
      ...starters,
      ...reached.sentences,
      ...(adaptive?.sentences ?? []),
    ],
    placement:
      adaptive?.placement ??
      files.placement.map((question) => ({
        ...question,
        setVersion: hskPreviewPlacement,
        ...(question.step === 'self-estimate'
          ? { options: hskEstimateOptions }
          : {}),
      })),
  });
}
