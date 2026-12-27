import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { rejectedSentences } from './hsk-sentence-review';
import type { ReleaseFiles } from './schemas';

const sourceId = 'tatoeba-native-mandarin';
const perCharacter = 2;
const han = /^\p{Unified_Ideograph}$/u;
const allowedText = /^[\p{Unified_Ideograph}，。！？、；：]+[。！？]$/u;
// Keep violent, sexual, political, insulting and imported-name samples out.
const unsuitable =
  /[杀死尸血枪毒赌奸裸妓淫鬼]|战争|武士|自杀|性[交爱感]|同性|强暴|恐怖|炸|政府|共产|主席|总统|台湾|西藏|独立|上帝|教会|混蛋|笨蛋|傻|白痴|滚[开出！]|讨厌|汤姆|玛丽|约翰|日本|日语|维族|男不坏|没穿|(?<![显名原论专译])著(?![名作])/u;

type Character = ReleaseFiles['characters'][number];

export const lessonSentenceSource = {
  id: sourceId,
  title: 'Tatoeba Mandarin sentences by self-declared native speakers',
  publisher: 'Tatoeba contributors',
  version: 'weekly export',
  url: 'https://tatoeba.org/',
  attribution:
    'Tatoeba contributors, CC BY 2.0 France. Each sentence ID ends in its Tatoeba number.',
  accessedOn: '2026-12-26',
  rights: {
    status: 'pending' as const,
    permittedUse:
      'Local preview under CC BY 2.0 France with attribution. Review each sentence before release.',
  },
};

/**
 * Picks sentences that pair one character with easier ones. Fillers favor the
 * level just below, so reading them shows which of those the learner missed.
 */
export function chooseLessonSentences(
  texts: { id: string; text: string }[],
  characters: ReadonlyMap<string, Character>,
  readingFor: (glyphs: string[], index: number) => string | undefined,
) {
  const ordinal = (glyph: string) =>
    Number(characters.get(glyph)!.level.replace('hsk-', ''));
  const candidates = texts.flatMap(({ id, text }) => {
    if (
      !allowedText.test(text) ||
      unsuitable.test(text) ||
      rejectedSentences.has(text)
    )
      return [];
    const glyphs = [...text].filter((glyph) => han.test(glyph));
    if (
      glyphs.length < 5 ||
      glyphs.length > 16 ||
      glyphs.some((glyph) => !characters.has(glyph))
    )
      return [];
    const distinct = [...new Set(glyphs)];
    const level = Math.max(...distinct.map(ordinal));
    const points = [...text];
    if (
      points.some(
        (glyph, index) =>
          han.test(glyph) &&
          ordinal(glyph) === level &&
          !readingFor(points, index),
      )
    )
      return [];
    return [
      {
        id,
        text,
        level,
        length: glyphs.length,
        taught: distinct.filter((glyph) => ordinal(glyph) === level),
        fillers: distinct.filter((glyph) => ordinal(glyph) === level - 1),
      },
    ];
  });
  type Candidate = (typeof candidates)[number];
  const byGlyph = new Map<string, Candidate[]>();
  for (const candidate of candidates)
    for (const glyph of candidate.taught) {
      const options = byGlyph.get(glyph);
      if (options) options.push(candidate);
      else byGlyph.set(glyph, [candidate]);
    }
  const used = new Map<string, number>();
  const chosen = new Map<string, Candidate>();
  const fresh = ({ fillers }: Candidate) =>
    fillers.reduce((sum, glyph) => sum + 1 / (1 + (used.get(glyph) ?? 0)), 0);
  for (const options of byGlyph.values()) {
    let needed =
      perCharacter - options.filter(({ id }) => chosen.has(id)).length;
    while (needed-- > 0) {
      const best = options
        .filter(({ id }) => !chosen.has(id))
        .sort(
          (a, b) =>
            a.taught.length - b.taught.length ||
            fresh(b) - fresh(a) ||
            a.length - b.length ||
            a.id.localeCompare(b.id, 'en'),
        )[0];
      if (!best) break;
      chosen.set(best.id, best);
      for (const glyph of best.fillers)
        used.set(glyph, (used.get(glyph) ?? 0) + 1);
    }
  }
  return [...chosen.values()].sort(
    (a, b) => a.level - b.level || a.id.localeCompare(b.id, 'en'),
  );
}

/** Reads the unpacked weekly exports named in the hand-testing runbook. */
export async function buildLessonSentences(
  directory: string,
  characters: ReadonlyMap<string, Character>,
  readingFor: (glyphs: string[], index: number) => string | undefined,
): Promise<ReleaseFiles['sentences']> {
  const [languages, detailed] = await Promise.all([
    readFile(join(directory, 'user_languages.csv'), 'utf8'),
    readFile(join(directory, 'cmn_sentences_detailed.tsv'), 'utf8'),
  ]);
  const native = new Set(
    languages.split('\n').flatMap((line) => {
      const [language, skill, user] = line.split('\t');
      return language === 'cmn' && skill === '5' && user ? [user] : [];
    }),
  );
  const seen = new Set<string>();
  const texts = detailed.split('\n').flatMap((line) => {
    const [id, , raw, user] = line.split('\t');
    const text = raw?.normalize('NFC');
    if (!id || !text || !user || !native.has(user) || seen.has(text)) return [];
    seen.add(text);
    return [{ id: 'tatoeba-' + id, text }];
  });
  return chooseLessonSentences(texts, characters, readingFor).map(
    ({ id, text }) =>
      lessonSentence({ id, text, sourceId }, characters, readingFor),
  );
}

/** Links each character of a line to its entry and its reading in context. */
export function lessonSentence(
  { id, text, sourceId }: { id: string; text: string; sourceId: string },
  characters: ReadonlyMap<string, Character>,
  readingFor: (glyphs: string[], index: number) => string | undefined,
): ReleaseFiles['sentences'][number] {
  const points = [...text];
  const spans = points.flatMap((surface, start) => {
    if (!han.test(surface)) return [];
    const character = characters.get(surface);
    if (!character)
      throw new Error(
        `Sentence ${text} needs the missing character ${surface}.`,
      );
    return [
      {
        start,
        end: start + 1,
        surface,
        characterId: character.id,
        readingId: readingFor(points, start) ?? character.primaryReadingId,
      },
    ];
  });
  const level = Math.max(
    ...spans.map(({ surface }) =>
      Number(characters.get(surface)!.level.replace('hsk-', '')),
    ),
  );
  return {
    id,
    text,
    level: 'hsk-' + level,
    purpose: 'lesson',
    prerequisiteIds: [],
    sourceId,
    spans,
  };
}
