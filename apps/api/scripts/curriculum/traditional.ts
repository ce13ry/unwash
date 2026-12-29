import { Converter } from 'opencc-js';
import type { CompiledRelease } from './compile';
import { pronunciationFor } from './pronunciation';
import type { ReleaseFiles } from './schemas';
import {
  addedWords,
  everyday,
  glosses,
  mainForms,
  mainReadings,
  phrases,
  splitCards,
  unsuitableExamples,
} from './traditional-forms';

/** Matches the Simplified release it converts. */
export const traditionalReleaseVersion = 'hsk-1-6-v3';
const releaseId = '01a2bd00-5c00-7000-8000-5472616e7631';
const reviewer = 'ai-agent-file-check-not-listened';
const addedSource = 'unwash-traditional-additions';
const examplesPerCard = 4;

const convert = Converter({ from: 'cn', to: 'tw' });

/** Converts text one character for one, so sentence positions still match. */
export function toTraditional(text: string) {
  const source = [...text];
  const result = [...convert(text)];
  if (result.length !== source.length)
    throw new Error(`Conversion changed the length of ${text}.`);
  for (const [index, glyph] of result.entries())
    result[index] = everyday[glyph] ?? glyph;
  for (const [phrase, replacement] of Object.entries(phrases)) {
    const from = [...phrase];
    for (let start = 0; start <= source.length - from.length; start += 1)
      if (from.every((glyph, offset) => source[start + offset] === glyph))
        result.splice(start, from.length, ...replacement);
  }
  // A character on its own takes the form its main card teaches.
  return source.length === 1
    ? (mainForms[text] ?? result[0]!)
    : result.join('');
}

/**
 * Converts the everyday words shown on cards. A character that splits is left
 * out, so its two cards keep the words chosen for each form.
 */
export function traditionalEverydayWords(
  words: Readonly<Record<string, readonly string[]>>,
) {
  return Object.fromEntries(
    Object.entries(words).flatMap(([glyph, entries]) => {
      const converted = entries.map((entry) => {
        const [text = '', ...rest] = entry.split('|');
        return [toTraditional(text), ...rest.map(toTraditional)].join('|');
      });
      const forms = new Set(
        entries.flatMap((entry, index) =>
          [...entry.split('|')[0]!].flatMap((item, position) =>
            item === glyph ? [[...converted[index]!][position]!] : [],
          ),
        ),
      );
      return forms.size === 1 ? [[[...forms][0]!, converted]] : [];
    }),
  ) as Record<string, string[]>;
}

const codePoint = (glyph: string) => glyph.codePointAt(0)!.toString(16);

type Character = ReleaseFiles['characters'][number];
type Reading = ReleaseFiles['readings'][number];
type Compound = ReleaseFiles['compounds'][number];

/** Turns a compiled Simplified release into the files of a Traditional one. */
export function traditionalFiles({ snapshot }: CompiledRelease): ReleaseFiles {
  const { track, levels, ...source } = snapshot;
  if (track.code !== 'mandarin-simplified')
    throw new Error('Expected a Simplified release.');
  const ordinals = new Map(levels.map(({ code, ordinal }) => [code, ordinal]));
  const sourceCharacters = new Map(
    source.characters.map((character) => [character.id, character]),
  );
  const sourceReadings = new Map(
    source.readings.map((reading) => [reading.id, reading]),
  );
  const clips = [...source.audio].sort(
    (a, b) => Number(b.syllableOnly ?? false) - Number(a.syllableOnly ?? false),
  );

  const characters = new Map<string, Character>();
  const readings = new Map<string, Reading>();
  /** The card that teaches each Traditional form. */
  const byGlyph = new Map<string, string>();
  /** Where each source card went. Two cards can become one. */
  const movedTo = new Map<string, string>();

  function addReading(
    id: string,
    characterId: string,
    numbered: string,
    sense: string,
    template: Reading,
  ) {
    const audioId =
      (template.numbered === numbered && template.audioId) ||
      clips.find((clip) => clip.numbered === numbered)?.id ||
      null;
    readings.set(id, {
      id,
      characterId,
      sense,
      numbered,
      ...pronunciationFor(numbered),
      audioId,
      ...(!audioId && {
        silentReason: numbered.endsWith('5')
          ? ('neutral-tone' as const)
          : ('no-recording' as const),
      }),
      sourceId: template.sourceId,
    });
    return id;
  }

  const inOrder = [...source.characters].sort(
    (a, b) =>
      ordinals.get(a.level)! - ordinals.get(b.level)! || a.rank - b.rank,
  );
  for (const character of inOrder) {
    const glyph = toTraditional(character.glyph);
    const existing = byGlyph.get(glyph);
    movedTo.set(character.id, existing ?? character.id);
    if (existing) continue;
    byGlyph.set(glyph, character.id);
    const gloss = glosses[glyph] ?? toTraditional(character.gloss);
    // Leaves room to place a split card right after its main card.
    const rank = character.rank * 10;
    characters.set(character.id, {
      ...character,
      glyph,
      gloss,
      rank,
      coverage: counterpart(character, glyph),
    });
    const primary = sourceReadings.get(character.primaryReadingId)!;
    addReading(
      primary.id,
      character.id,
      mainReadings[glyph] ?? primary.numbered,
      gloss,
      primary,
    );
  }

  function counterpart(character: Character, glyph: string) {
    const { coverage } = character;
    return coverage.status === 'verified' && glyph !== character.glyph
      ? { ...coverage, correspondence: 'reviewed-script-counterpart' as const }
      : coverage;
  }

  /** Finds the card for a form, adding one when a character splits. */
  function cardFor(origin: Character, glyph: string) {
    const existing = byGlyph.get(glyph);
    if (existing) return existing;
    const card = splitCards[glyph];
    if (!card)
      throw new Error(`Review the new form ${glyph} of ${origin.glyph}.`);
    // The main card may keep an ID made from this form, as 乾 does from 干.
    const id = `${origin.id}-${codePoint(glyph)}`;
    const primaryReadingId = id + '-primary';
    const siblings = [...characters.values()].filter(
      ({ level, rank }) =>
        level === origin.level && Math.floor(rank / 10) === origin.rank,
    );
    byGlyph.set(glyph, id);
    const added: Character = {
      ...origin,
      id,
      glyph,
      gloss: card.gloss,
      rank: origin.rank * 10 + siblings.length,
      primaryReadingId,
      coverage: counterpart(origin, glyph),
    };
    // The counterpart named by the source belongs to the main card.
    delete added.counterpartId;
    characters.set(id, added);
    addReading(
      primaryReadingId,
      id,
      card.numbered,
      card.gloss,
      sourceReadings.get(origin.primaryReadingId)!,
    );
    return id;
  }

  // Readings that belong to a split form, such as the 髮 reading of 发.
  const claimed = new Set<string>();
  const texts = [...source.compounds, ...source.sentences];
  const converted = new Map(
    texts.map(({ text }) => [text, [...toTraditional(text)]]),
  );
  const usesOf = (row: (typeof texts)[number]) =>
    'uses' in row
      ? row.uses.map((use, index) => ({ ...use, start: index }))
      : row.spans;
  for (const row of texts)
    for (const { characterId, readingId, start } of usesOf(row)) {
      const origin = sourceCharacters.get(characterId)!;
      const id = cardFor(origin, converted.get(row.text)![start]!);
      if (id !== movedTo.get(characterId)) claimed.add(readingId);
    }

  /** Points a use of a Simplified character at its Traditional card. */
  function moveUse(characterId: string, readingId: string, glyph: string) {
    const origin = sourceCharacters.get(characterId)!;
    const reading = sourceReadings.get(readingId)!;
    const id = cardFor(origin, glyph);
    const card = characters.get(id)!;
    const primary = readings.get(card.primaryReadingId)!;
    const main = readingId === origin.primaryReadingId;
    const isMainCard = id === characterId;
    if (
      reading.numbered === primary.numbered ||
      (isMainCard && (main || claimed.has(readingId))) ||
      (main && id !== movedTo.get(characterId))
    )
      return { characterId: id, readingId: primary.id };
    const kept = isMainCard
      ? readingId
      : id + '-' + reading.numbered.replaceAll('ü', 'v');
    if (!readings.has(kept))
      addReading(
        kept,
        id,
        reading.numbered,
        isMainCard ? toTraditional(reading.sense) : card.gloss,
        reading,
      );
    return { characterId: id, readingId: kept };
  }

  const pronounce = (uses: Compound['uses']) => {
    const numbered = uses
      .map(
        ({ readingId, override }) =>
          override?.numbered ?? readings.get(readingId)!.numbered,
      )
      .join(' ');
    return { numbered, ...pronunciationFor(numbered) };
  };
  const split = new Set<string>();
  const compounds: Compound[] = source.compounds.map((compound) => {
    if (compound.audioId)
      throw new Error('Word recordings need a Traditional transcript.');
    const glyphs = converted.get(compound.text)!;
    const uses = compound.uses.map((use, index) => ({
      ...use,
      ...moveUse(use.characterId, use.readingId, glyphs[index]!),
      ...(use.override && {
        override: {
          ...use.override,
          reason: toTraditional(use.override.reason),
        },
      }),
    }));
    const cards = new Map<string, number>();
    for (const { characterId, order } of compound.cards)
      for (const [index, use] of compound.uses.entries())
        if (use.characterId === characterId)
          cards.set(uses[index]!.characterId, order);
    return {
      ...compound,
      text: glyphs.join(''),
      ...(compound.gloss && { gloss: toTraditional(compound.gloss) }),
      ...pronounce(uses),
      uses,
      cards: [...cards].map(([characterId, order]) => ({ characterId, order })),
    };
  });
  const sentences = source.sentences.map((sentence) => {
    const glyphs = converted.get(sentence.text)!;
    return {
      ...sentence,
      text: glyphs.join(''),
      prerequisiteIds: [
        ...new Set(sentence.prerequisiteIds.map((id) => movedTo.get(id)!)),
      ],
      spans: sentence.spans.map((span) => ({
        ...span,
        surface: glyphs[span.start]!,
        ...moveUse(span.characterId, span.readingId, glyphs[span.start]!),
      })),
    };
  });

  for (const id of characters.keys()) {
    if (!sourceCharacters.has(id)) split.add(id);
  }
  for (const character of source.characters) {
    const forms = new Set(
      texts.flatMap((row) =>
        usesOf(row)
          .filter(({ characterId }) => characterId === character.id)
          .map(({ start }) => converted.get(row.text)![start]!),
      ),
    );
    if (forms.size > 1 || movedTo.get(character.id) !== character.id)
      split.add(movedTo.get(character.id)!);
  }
  for (const word of addedWords) {
    const [text, numbered, gloss] = word.split('|') as [string, string, string];
    const syllables = numbered.split(' ');
    const uses = [...text].map((glyph, index) => {
      const characterId = byGlyph.get(glyph);
      const reading = [...readings.values()].find(
        (row) =>
          row.characterId === characterId && row.numbered === syllables[index],
      );
      if (!characterId || !reading)
        throw new Error(`${text} needs a card and reading for ${glyph}.`);
      return { characterId, readingId: reading.id };
    });
    compounds.push({
      id: 'traditional-' + [...text].map((glyph) => codePoint(glyph)).join('-'),
      text,
      ...pronounce(uses),
      gloss,
      sourceId: addedSource,
      uses,
      cards: [...new Set(uses.map(({ characterId }) => characterId))]
        .filter((id) => split.has(id))
        .map((characterId) => ({ characterId, order: 1 })),
      audioId: null,
    });
  }
  // Fill out the examples of split cards, then number them again.
  for (const id of split) {
    const shown = compounds
      .filter(({ cards }) => cards.some((card) => card.characterId === id))
      .sort((a, b) => orderOf(a, id) - orderOf(b, id));
    for (const compound of compounds) {
      if (shown.length >= examplesPerCard) break;
      if (
        !shown.includes(compound) &&
        !unsuitableExamples.has(compound.text) &&
        compound.uses.some(({ characterId }) => characterId === id)
      )
        shown.push(compound);
    }
    for (const [index, compound] of shown.entries())
      compound.cards = [
        ...compound.cards.filter(({ characterId }) => characterId !== id),
        ...(index < examplesPerCard
          ? [{ characterId: id, order: index + 1 }]
          : []),
      ];
  }

  const sentenceById = new Map(sentences.map((row) => [row.id, row]));
  const milestones = source.milestones.map((milestone) => ({
    ...milestone,
    characterIds: [
      ...new Set([
        ...milestone.characterIds.map((id) => movedTo.get(id)!),
        // A closing passage may use the second form of a split character.
        ...(milestone.challenge
          ? sentenceById
              .get(milestone.challenge.sentenceId)!
              .spans.map(({ characterId }) => characterId)
          : []),
      ]),
    ],
  }));

  const usedReadings = new Set([
    ...[...characters.values()].map(({ primaryReadingId }) => primaryReadingId),
    ...compounds.flatMap(({ uses }) => uses.map(({ readingId }) => readingId)),
    ...sentences.flatMap(({ spans }) =>
      spans.map(({ readingId }) => readingId),
    ),
  ]);
  const finalReadings = [...readings.values()].filter(({ id }) =>
    usedReadings.has(id),
  );
  const finalCompounds = compounds.filter(({ cards }) => cards.length);

  return {
    ...source,
    release: {
      ...source.release,
      releaseId,
      trackCode: 'mandarin-traditional',
      version: traditionalReleaseVersion,
      parent: null,
      sourceIds: [...source.release.sourceIds, addedSource],
    },
    characters: [...characters.values()],
    readings: finalReadings,
    compounds: finalCompounds,
    sentences,
    milestones,
    // The walkthrough belongs to the first transit fixture.
    week: null,
    sources: [
      ...source.sources.map((row) =>
        row.id === 'tatoeba-native-mandarin' && row.rights.status === 'cleared'
          ? {
              ...row,
              rights: {
                ...row.rights,
                permittedUse:
                  'Sentences converted to Traditional characters under CC BY 2.0 France with attribution.',
              },
            }
          : row,
      ),
      {
        id: addedSource,
        title: 'Words added for Traditional cards',
        publisher: 'Unwash',
        version: '2026-12-28',
        accessedOn: '2026-12-28',
        rights: {
          status: 'cleared' as const,
          permittedUse:
            'Original Unwash content, reviewed by the AI agent for the project owner.',
          evidenceRef: 'traditional-hsk-1-6-v3-agent-review',
          channels: ['repository' as const, 'app' as const],
        },
      },
    ],
    audio: source.audio.flatMap((asset) => {
      const targets = finalReadings.filter(
        ({ audioId }) => audioId === asset.id,
      );
      if (!targets.length || asset.review.status !== 'approved') return [];
      const { review } = asset;
      const glyphs = new Set(
        targets.map(({ characterId }) => characters.get(characterId)!.glyph),
      );
      // One recorded syllable can serve both forms of a split character.
      const syllableOnly = asset.syllableOnly || glyphs.size > 1;
      return [
        {
          ...asset,
          ...(syllableOnly
            ? { syllableOnly: true, targetText: asset.numbered }
            : { targetText: [...glyphs][0]! }),
          review: {
            ...review,
            uses: targets.map(
              ({ id }) =>
                review.uses.find(
                  (use) => use.kind === 'reading' && use.id === id,
                ) ?? { kind: 'reading' as const, id, addedBy: reviewer },
            ),
          },
        },
      ];
    }),
  };
}

function orderOf({ cards }: Compound, id: string) {
  return cards.find(({ characterId }) => characterId === id)!.order;
}
