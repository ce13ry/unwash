import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { approvedReadingAudio } from '../../src/reviewed-reading';
import { compileRelease } from './compile';
import {
  compileHskPreview,
  currentHskPreview,
  earlierHskPreview,
  hskPreviewSources,
} from './hsk-preview';

const root = fileURLToPath(new URL('../../../../curriculum/', import.meta.url));
const referenceSchema = z.strictObject({
  sha256: z.string(),
  levels: z.record(z.string(), z.array(z.string().regex(/^\p{Script=Han}$/u))),
});
type Edition = {
  edition: string;
  url: string;
  sha256: string;
  levels: { level: number; required: number }[];
};

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { reference: { type: 'string' }, json: { type: 'boolean' } },
  });
  const [version = ''] = positionals;
  if (positionals.length !== 1 || !/^[\w][\w.-]{0,63}$/.test(version))
    throw new Error(
      'Usage: curriculum:hsk-gaps <simplified-version> [--reference <local-json>] [--json]',
    );
  const previewVersion =
    version === currentHskPreview || version === earlierHskPreview
      ? version
      : undefined;
  const previewSources = previewVersion
    ? hskPreviewSources(process.env)
    : undefined;
  if (previewVersion && !previewSources)
    throw new Error('Set the three local HSK preview source paths.');
  const [{ snapshot }, edition, reference] = await Promise.all([
    previewSources && previewVersion
      ? compileHskPreview(root, previewSources, previewVersion)
      : compileRelease(
          root,
          join(root, 'releases', 'mandarin-simplified', version),
        ),
    readFile(join(root, 'hsk-3-reading-edition.json'), 'utf8').then(
      (json) => JSON.parse(json) as Edition,
    ),
    values.reference
      ? readFile(values.reference, 'utf8').then((json) =>
          referenceSchema.parse(JSON.parse(json)),
        )
      : undefined,
  ]);
  if (
    reference &&
    (reference.sha256 !== edition.sha256 ||
      Object.keys(reference.levels).length !== edition.levels.length ||
      edition.levels.some(
        ({ level, required }) => reference.levels[level]?.length !== required,
      ) ||
      new Set(Object.values(reference.levels).flat()).size !==
        edition.levels.reduce((total, level) => total + level.required, 0))
  )
    throw new Error(
      'The local inventory does not match the pinned HSK reading edition.',
    );

  const audio = new Map(snapshot.audio.map((asset) => [asset.id, asset]));
  const exampleCards = new Set(
    snapshot.compounds.flatMap(({ cards }) =>
      cards.map(({ characterId }) => characterId),
    ),
  );
  const byGlyph = new Map(snapshot.characters.map((row) => [row.glyph, row]));
  const byCharacter = new Map<string, typeof snapshot.readings>();
  for (const reading of snapshot.readings) {
    const group = byCharacter.get(reading.characterId) ?? [];
    group.push(reading);
    byCharacter.set(reading.characterId, group);
  }
  const levels = edition.levels.map(({ level, required }) => {
    const code = 'hsk-' + level;
    const glyphs = reference?.levels[level];
    const present = glyphs
      ? glyphs.flatMap((glyph) => {
          const row = byGlyph.get(glyph);
          return row ? [row] : [];
        })
      : snapshot.characters.filter((row) => row.level === code);
    const verified = present.filter(
      ({ level: assigned, coverage }) =>
        assigned === code &&
        coverage.status === 'verified' &&
        coverage.type === 'character' &&
        coverage.correspondence === 'source-form' &&
        coverage.hskBand === String(level) &&
        ['hsk-3-2025-11', 'hsk-3-reading-' + level].includes(coverage.sourceId),
    );
    return {
      level,
      available: snapshot.levels.some((row) => row.code === code),
      required,
      present: present.length,
      verified: verified.length,
      withApprovedAudio: verified.filter(({ id, glyph }) =>
        byCharacter
          .get(id)
          ?.every((reading) => approvedReadingAudio(glyph, reading, audio)),
      ).length,
      withExamples: verified.filter(({ id }) => exampleCards.has(id)).length,
      missing: required - (glyphs ? present.length : verified.length),
      ...(glyphs && {
        missingGlyphs: glyphs.filter((glyph) => !byGlyph.has(glyph)),
        misplacedGlyphs: present
          .filter((row) => row.level !== code)
          .map(({ glyph }) => glyph),
      }),
    };
  });
  if (values.json)
    console.log(
      JSON.stringify(
        { edition: edition.edition, source: edition.url, levels },
        null,
        2,
      ),
    );
  else {
    console.log(edition.edition);
    console.log(
      reference
        ? 'Compared with the local syllabus inventory.'
        : 'Gaps are measured against verified coverage claims. Pass --reference for an exact glyph comparison.',
    );
    console.table(levels, [
      'level',
      'available',
      'required',
      'present',
      'verified',
      'withApprovedAudio',
      'withExamples',
      'missing',
    ]);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
