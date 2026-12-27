import { pronunciationFor } from './pronunciation';
import {
  entityKinds,
  type Levels,
  type ReleaseFiles,
  type Tracks,
} from './schemas';

const han = /^\p{Unified_Ideograph}$/u;
const sentenceSeparator = /^[\p{P} ]$/u;

export function validateRelease(
  files: ReleaseFiles,
  tracks: Tracks,
  levels: Levels,
) {
  const errors: string[] = [];
  const pending: string[] = [];
  const check = (condition: unknown, at: string, message: string) => {
    if (!condition) errors.push(`${at}: ${message}`);
  };
  const unique = (values: readonly (string | number)[], at: string) =>
    check(
      new Set(values).size === values.length,
      at,
      'Duplicate identifier or position.',
    );
  const {
    release,
    characters,
    readings,
    compounds,
    sentences,
    milestones,
    audio,
    placement,
    sources,
    week,
  } = files;
  const crosswalk = files['legacy-hsk'];
  const track = tracks.find((item) => item.code === release.trackCode);
  const trackLevels = levels.filter(
    (level) =>
      level.trackCode === release.trackCode &&
      release.levelCodes.includes(level.code),
  );
  const byId = <T extends { id: string }>(rows: readonly T[]) =>
    new Map(rows.map((row) => [row.id, row]));
  const levelByCode = new Map(trackLevels.map((level) => [level.code, level]));
  const characterById = byId(characters);
  const readingById = byId(readings);
  const compoundById = byId(compounds);
  const sentenceById = byId(sentences);
  const audioById = byId(audio);
  const sourcesById = byId(sources);
  const crosswalkById = byId(crosswalk);
  const allowedSources = new Set(release.sourceIds);
  const known = new Set(week?.knownCharacterIds ?? []);

  unique(
    tracks.map((item) => item.code),
    'tracks.json',
  );
  unique(
    levels.map((level) => `${level.trackCode}/${level.code}`),
    'levels.json code',
  );
  unique(
    levels.map((level) => `${level.trackCode}/${level.ordinal}`),
    'levels.json ordinal',
  );
  check(
    track && trackLevels.length,
    'release.json trackCode',
    'Track and levels are required.',
  );
  check(
    release.parent?.releaseId !== release.releaseId,
    'release.json parent',
    'A release cannot be its own parent.',
  );
  unique(release.files, 'release.json files');
  unique(release.levelCodes, 'release.json levelCodes');
  check(
    trackLevels.length === release.levelCodes.length,
    'release.json levelCodes',
    'Unknown same-track level.',
  );
  unique(release.sourceIds, 'release.json sourceIds');
  for (const id of release.sourceIds) {
    check(
      sourcesById.has(id),
      'release.json sourceIds',
      `Unknown source ${id}.`,
    );
  }
  for (const kind of entityKinds) {
    unique(
      files[kind].map((row) => row.id),
      `${kind}.json id`,
    );
    if (kind === 'sources') continue;
    for (const row of files[kind]) {
      check(
        allowedSources.has(row.sourceId) && sourcesById.has(row.sourceId),
        `${kind}.json ${row.id} sourceId`,
        `Unknown or undeclared source ${row.sourceId}.`,
      );
    }
  }

  function requireRights(
    id: string,
    at: string,
    channels: ('repository' | 'app' | 'public-media')[],
  ) {
    const rights = sourcesById.get(id)?.rights;
    if (rights?.status === 'reference-only') {
      errors.push(`${at}: Source ${id} is reference-only.`);
    } else if (
      rights?.status !== 'cleared' ||
      channels.some((channel) => !rights.channels.includes(channel))
    ) {
      pending.push(`${at}: Rights clearance for ${id} is incomplete.`);
    }
  }

  function checkPronunciation(
    item: { numbered: string; pinyin: string; zhuyin: string },
    at: string,
  ) {
    try {
      const expected = pronunciationFor(item.numbered);
      check(
        item.pinyin === expected.pinyin,
        at,
        `Expected Pinyin ${expected.pinyin}.`,
      );
      check(
        item.zhuyin === expected.zhuyin,
        at,
        `Expected Zhuyin ${expected.zhuyin}.`,
      );
    } catch (error) {
      errors.push(`${at}: ${(error as Error).message}.`);
    }
  }

  function range(min: string, max: string, at: string) {
    const lo = levelByCode.get(min)?.ordinal;
    const hi = levelByCode.get(max)?.ordinal;
    check(
      lo !== undefined && hi !== undefined && lo <= hi,
      at,
      'Expected an ordered same-track level range.',
    );
    return { lo, hi };
  }

  function readingUse(
    item: { characterId: string; readingId: string },
    at: string,
  ) {
    const character = characterById.get(item.characterId);
    const reading = readingById.get(item.readingId);
    check(character, at, `Unknown character ${item.characterId}.`);
    check(
      reading?.characterId === item.characterId,
      at,
      `Reading ${item.readingId} must belong to ${item.characterId}.`,
    );
    return { character, reading };
  }

  function checkAsset(
    item: {
      id: string;
      audioId: string | null;
      numbered: string;
      silentReason?: 'neutral-tone' | 'no-recording' | undefined;
    },
    kind: 'reading' | 'compound',
    glyph: string | undefined,
    at: string,
  ) {
    check(
      !item.silentReason ||
        (!item.audioId &&
          item.numbered.endsWith('5') ===
            (item.silentReason === 'neutral-tone')),
      at,
      'The silent reason does not match the reading.',
    );
    if (!item.audioId) {
      if (kind === 'reading' && !item.silentReason)
        pending.push(`${at}: Audio is required for every reading.`);
      return;
    }
    const asset = audioById.get(item.audioId);
    check(asset, at, `Unknown audio asset ${item.audioId}.`);
    if (!asset) return;
    check(
      asset.numbered === item.numbered &&
        (asset.syllableOnly
          ? kind === 'reading' &&
            asset.source === 'licensed-recording' &&
            asset.targetText === item.numbered
          : asset.targetText === glyph),
      at,
      'Audio target or numbered reading differs.',
    );
    if (asset.review.status !== 'approved') {
      pending.push(`${at}: Audio requires approval.`);
    } else if (
      !asset.review.uses.some((use) => use.kind === kind && use.id === item.id)
    ) {
      // A preview may try a clip on another character before that use is approved.
      if (release.intent === 'preview')
        pending.push(`${at}: Audio requires approval for this use.`);
      else check(false, at, 'Audio approval does not cover this use.');
    }
  }

  unique(
    characters.map((row) => row.glyph),
    'characters.json glyph',
  );
  unique(
    characters.map((row) => `${row.level}/${row.rank}`),
    'characters.json level/rank',
  );
  const prerequisiteCount = new Map(
    characters.map((row) => [row.id, row.prerequisiteIds.length]),
  );
  const dependents = new Map<string, string[]>();
  for (const row of characters) {
    const at = `characters.json ${row.id}`;
    const level = levelByCode.get(row.level);
    check(level, at, `Unknown same-track level ${row.level}.`);
    readingUse(
      { characterId: row.id, readingId: row.primaryReadingId },
      at + ' primaryReadingId',
    );
    requireRights(row.sourceId, at, ['repository', 'app']);
    check(
      allowedSources.has(row.coverage.sourceId) &&
        sourcesById.has(row.coverage.sourceId),
      at + ' coverage',
      'Coverage source must be declared.',
    );
    if (row.coverage.status === 'verified') {
      check(
        level?.hskBand === row.coverage.hskBand,
        at + ' coverage',
        'Coverage and level bands differ.',
      );
    } else {
      pending.push(`${at}: HSK coverage has not been verified.`);
    }
    unique(row.prerequisiteIds, at + ' prerequisiteIds');
    for (const id of row.prerequisiteIds) {
      const other = characterById.get(id);
      check(
        other && id !== row.id,
        at + ' prerequisiteIds',
        `Invalid prerequisite ${id}.`,
      );
      if (!other || !level) continue;
      const otherLevel = levelByCode.get(other.level);
      check(
        known.has(id) ||
          (otherLevel &&
            (otherLevel.ordinal < level.ordinal ||
              (otherLevel.ordinal === level.ordinal && other.rank < row.rank))),
        at + ' prerequisiteIds',
        `Prerequisite ${id} must be earlier in the teaching sequence.`,
      );
      const users = dependents.get(id) ?? [];
      users.push(row.id);
      dependents.set(id, users);
    }
  }
  const available = characters
    .filter((row) => prerequisiteCount.get(row.id) === 0)
    .map((row) => row.id);
  for (let index = 0; index < available.length; index++) {
    for (const id of dependents.get(available[index]!) ?? []) {
      const remaining = prerequisiteCount.get(id)! - 1;
      prerequisiteCount.set(id, remaining);
      if (remaining === 0) available.push(id);
    }
  }
  check(
    available.length === characters.length,
    'characters.json prerequisiteIds',
    'Cyclic or unresolved prerequisites.',
  );

  for (const row of readings) {
    const at = `readings.json ${row.id}`;
    const character = characterById.get(row.characterId);
    check(character, at, `Unknown character ${row.characterId}.`);
    check(
      !row.numbered.includes(' '),
      at,
      'A character reading requires one syllable.',
    );
    checkPronunciation(row, at);
    checkAsset(row, 'reading', character?.glyph, at);
    requireRights(row.sourceId, at, ['repository', 'app']);
  }
  const cardPositions: string[] = [];
  const cards = new Set<string>();
  for (const row of compounds) {
    const at = `compounds.json ${row.id}`;
    const glyphs = [...row.text];
    check(
      glyphs.length === row.uses.length,
      at + ' uses',
      'Each glyph requires one reading reference.',
    );
    const syllables = row.uses.map((use, index) => {
      const { character, reading } = readingUse(use, `${at} uses[${index}]`);
      check(
        character?.glyph === glyphs[index],
        at + ' uses',
        `Glyph differs at position ${index}.`,
      );
      check(
        !use.override?.numbered.includes(' '),
        at + ' uses',
        'A position override requires one syllable.',
      );
      return use.override?.numbered ?? reading?.numbered;
    });
    check(
      syllables.join(' ') === row.numbered,
      at + ' numbered',
      'Numbered Pinyin differs from the referenced readings.',
    );
    unique(
      row.cards.map((card) => card.characterId),
      at + ' cards',
    );
    for (const card of row.cards) {
      check(
        row.uses.some((use) => use.characterId === card.characterId),
        at + ' cards',
        `Teaching character ${card.characterId} must occur in the compound.`,
      );
      cards.add(card.characterId);
      cardPositions.push(`${card.characterId}/${card.order}`);
    }
    checkPronunciation(row, at);
    checkAsset(row, 'compound', row.text, at);
    requireRights(row.sourceId, at, ['repository', 'app']);
  }
  unique(cardPositions, 'compounds.json card display positions');
  for (const row of characters) {
    check(
      known.has(row.id) || cards.has(row.id),
      `characters.json ${row.id}`,
      'Teaching character needs a compound.',
    );
  }

  for (const row of sentences) {
    const at = `sentences.json ${row.id}`;
    check(
      levelByCode.has(row.level),
      at,
      `Unknown same-track level ${row.level}.`,
    );
    requireRights(row.sourceId, at, ['repository', 'app']);
    unique(row.prerequisiteIds, at + ' prerequisiteIds');
    for (const id of row.prerequisiteIds) {
      check(
        characterById.has(id),
        at + ' prerequisiteIds',
        `Unknown prerequisite ${id}.`,
      );
    }
    const points = [...row.text];
    const touched = new Set<number>();
    let end = 0;
    for (const span of row.spans) {
      const where = `${at} spans[${span.start},${span.end})`;
      const { character } = readingUse(span, where);
      check(
        span.start >= end &&
          span.end === span.start + 1 &&
          span.end <= points.length,
        where,
        'Expected one ordered, non-overlapping code point inside the sentence.',
      );
      check(
        points[span.start] === span.surface &&
          character?.glyph === span.surface,
        where,
        'Span surface and referenced Han glyph must match the sentence.',
      );
      touched.add(span.start);
      end = span.end;
    }
    for (const [index, point] of points.entries()) {
      check(
        han.test(point) ? touched.has(index) : sentenceSeparator.test(point),
        at + ' text',
        `Uncovered Han or unsupported character at code point ${index}.`,
      );
    }
  }

  for (const row of milestones) {
    const at = `milestones.json ${row.id}`;
    const { lo, hi } = range(row.minLevel, row.maxLevel, at);
    unique(row.characterIds, at + ' characterIds');
    requireRights(row.sourceId, at, ['repository', 'app']);
    for (const id of row.characterIds) {
      const character = characterById.get(id);
      const ordinal = character && levelByCode.get(character.level)?.ordinal;
      check(
        ordinal !== undefined &&
          lo !== undefined &&
          hi !== undefined &&
          ordinal >= lo &&
          ordinal <= hi,
        at,
        `Character ${id} must be in the milestone range.`,
      );
    }
    if (row.challenge) {
      const passage = sentenceById.get(row.challenge.sentenceId);
      check(
        passage?.purpose === 'milestone',
        at,
        'A challenge must reference a milestone passage.',
      );
      if (passage) {
        const required = new Set(row.characterIds);
        check(
          passage.spans.every(({ characterId }) => required.has(characterId)) &&
            passage.prerequisiteIds.every((id) => required.has(id)),
          at,
          'Every challenge character and prerequisite must be required by the milestone.',
        );
      }
    }
  }

  for (const row of audio) {
    const at = `audio.json ${row.id}`;
    check(
      row.source !== 'licensed-recording' || (row.originUrl && row.attribution),
      at,
      'Licensed recordings require an origin URL and attribution.',
    );
    check(
      row.key === `pronunciation/sha256/${row.id}.mp3`,
      at,
      'Object key must reflect the final bytes hash.',
    );
    try {
      pronunciationFor(row.numbered);
    } catch (error) {
      errors.push(`${at}: ${(error as Error).message}.`);
    }
    requireRights(row.sourceId, at, ['public-media']);
    if (row.review.status !== 'approved') {
      pending.push(`${at}: Asset requires approval.`);
      continue;
    }
    unique(
      row.review.uses.map((use) => `${use.kind}/${use.id}`),
      at + ' review uses',
    );
    for (const use of row.review.uses) {
      const target =
        use.kind === 'reading'
          ? readingById.get(use.id)
          : compoundById.get(use.id);
      check(
        target?.audioId === row.id,
        at,
        `Approval points to an unmatched use ${use.kind}/${use.id}.`,
      );
    }
  }

  unique(
    crosswalk.map((row) => row.legacyLevel),
    'legacy-hsk.json legacyLevel',
  );
  for (const row of crosswalk) {
    const at = `legacy-hsk.json ${row.id}`;
    check(
      (row.status === 'unmapped') === (row.range === null),
      at,
      'Only unmapped entries omit the target range.',
    );
    if (row.range) range(row.range.min, row.range.max, at);
  }

  unique(
    placement.map((row) => `${row.setVersion}/${row.order}`),
    'placement.json order',
  );
  for (const row of placement) {
    const at = `placement.json ${row.id}`;
    requireRights(row.sourceId, at, ['repository', 'app']);
    if (row.step === 'edge') {
      const sentence = sentenceById.get(row.sentenceId);
      check(
        sentence?.purpose === 'placement' && sentence.level === row.level,
        at,
        'The question must reference a placement sentence at its level.',
      );
      continue;
    }
    unique(
      row.options.map((option) => option.id),
      at + ' options',
    );
    if (row.step === 'self-estimate') {
      check(
        row.options.some(
          (option) => option.id === 'unknown' && !option.legacyId,
        ),
        at,
        'Include a choice for learners who do not know their level.',
      );
      for (const option of row.options) {
        check(
          option.id === 'unknown' ||
            (option.legacyId && crosswalkById.has(option.legacyId)),
          at,
          `Unknown legacy reference for option ${option.id}.`,
        );
      }
    }
  }

  if (release.intent === 'fixture')
    check(week, 'week.json', 'The fixture needs a complete walkthrough.');
  if (week) {
    const at = 'week.json';
    const milestone = milestones.find((row) => row.id === week.milestoneId);
    check(milestone, at, 'Unknown walkthrough milestone.');
    unique(week.knownCharacterIds, at + ' knownCharacterIds');
    for (const id of known)
      check(
        characterById.has(id),
        at,
        `Unknown already-known character ${id}.`,
      );
    const learned = new Set(known);
    const weekOrder = [
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ];
    for (const [index, day] of week.weekdays.entries()) {
      check(
        day.day === weekOrder[index],
        at,
        'Expected Monday through Saturday in order.',
      );
      const where = at + ' ' + day.day;
      unique(day.sentenceIds, where + ' sentenceIds');
      for (const id of day.characterIds) {
        check(
          characterById.has(id) &&
            milestone?.characterIds.includes(id) &&
            !learned.has(id),
          where,
          `Expected a distinct new milestone character ${id}.`,
        );
        const prerequisites = characterById.get(id)?.prerequisiteIds ?? [];
        check(
          prerequisites.every((item) => learned.has(item)),
          where,
          `Prerequisites for ${id} are unavailable.`,
        );
        learned.add(id);
      }
      for (const id of day.sentenceIds) {
        const sentence = sentenceById.get(id);
        check(
          sentence?.purpose === 'lesson',
          where,
          `Unknown lesson sentence ${id}.`,
        );
        check(
          sentence?.spans.every((span) => learned.has(span.characterId)) &&
            sentence.prerequisiteIds.every((item) => learned.has(item)),
          where,
          `Sentence ${id} uses characters outside the walkthrough's learned pool.`,
        );
      }
    }
    const newIds = week.weekdays.flatMap((day) => day.characterIds);
    for (const id of week.sunday.repeatExposureIds) {
      check(
        newIds.includes(id),
        at + ' sunday',
        `Repeated exposure ${id} was not learned this week.`,
      );
    }
    const sunday = [...new Set([...newIds, ...week.sunday.repeatExposureIds])];
    check(
      sunday.length === 30 &&
        sunday.every(
          (id, index) => id === week.sunday.expectedCharacterIds[index],
        ),
      at + ' sunday',
      'Expected each learned character once in first-seen order.',
    );
    const placementSteps = placement.some(({ step }) => step === 'level-choice')
      ? ['level-choice', 'practical', 'edge']
      : ['self-estimate', 'practical', 'edge'];
    check(
      placementSteps.every((step) =>
        placement.some((row) => row.step === step),
      ),
      'placement.json',
      'Fixture must exercise all three placement steps.',
    );
  }
  return {
    errors: errors.sort(),
    pending: [...new Set(pending)].sort(),
    track,
    trackLevels,
  };
}
