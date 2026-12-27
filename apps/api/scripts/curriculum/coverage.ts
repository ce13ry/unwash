import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { compileRelease } from './compile';
import {
  findReadingGaps,
  readingRankings,
  simulateLessons,
} from './reading-coverage';

const registry = fileURLToPath(
  new URL('../../../../curriculum/', import.meta.url),
);

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { minimum: { type: 'string', default: '3' } },
  });
  const [track = '', version = ''] = positionals;
  const minimum = Number(values.minimum);
  if (
    positionals.length !== 2 ||
    !/^mandarin-(simplified|traditional)$/.test(track) ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(version) ||
    ![0, 1, 2, 3].includes(minimum)
  )
    throw new Error(
      'Usage: curriculum:coverage <track> <version> [--minimum <0-3>]',
    );
  const { snapshot } = await compileRelease(
    registry,
    join(registry, 'releases', track, version),
  );
  const ordinals = snapshot.levels.map(({ ordinal }) => ordinal);
  const start = Math.min(...ordinals);
  const target = Math.max(...ordinals);
  for (const ranking of readingRankings(snapshot, start, target)) {
    const lessons = simulateLessons(snapshot, {
      start,
      target,
      pace: 5,
      ranking,
    });
    console.log(
      `${track} ${version}, all levels at five characters per day (${ranking.join(', ') || 'no eligible goals'})`,
    );
    for (const [index, { glyphs, sentences }] of lessons.entries()) {
      const text = snapshot.sentences
        .filter(({ id }) => sentences.includes(id))
        .map((sentence) => sentence.text);
      console.log(`${index + 1}. ${glyphs}  ${text.join(' ') || '(none)'}`);
    }
  }
  const gaps = findReadingGaps(snapshot, minimum);
  for (const gap of gaps)
    console.log(
      `Gap: levels ${gap.start}-${gap.target}, ${gap.pace} per day, known ${gap.known}, ranking ${gap.ranking.join(', ')}, lesson ${gap.lesson} (${gap.glyphs}) has ${gap.found}`,
    );
  console.log(`${gaps.length} lessons have fewer than ${minimum} sentences.`);
  if (gaps.length) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
