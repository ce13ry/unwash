import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { sha256 } from './compile';
import type { WeiGaoClip } from './hsk-syllable-audio';

// Turns the archive's single-character FLAC files into preview clips, following
// the processing of the approved transit set. Files are named like zhan4_站.flac.
const run = promisify(execFile);
const {
  values: { from, to, ffmpeg = 'ffmpeg' },
} = parseArgs({
  options: {
    from: { type: 'string' },
    to: { type: 'string' },
    ffmpeg: { type: 'string' },
  },
});
if (!from || !to)
  throw new Error(
    'Usage: prepare-wei-gao --from <flac-dir> --to <audio-dir> [--ffmpeg <path>]',
  );

const decibels = (power: number) => 10 * Math.log10(power + 1e-12);

async function measure(file: string) {
  const { stdout } = await run(
    ffmpeg,
    // prettier-ignore
    ['-v', 'error', '-i', file, '-af', 'highpass=f=60', '-ac', '1', '-ar', '44100', '-f', 'f32le', '-'],
    { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 },
  );
  const samples = new Float32Array(
    stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length),
  );
  const power = (start: number, end: number) =>
    samples
      .subarray(start, end)
      .reduce((sum, value) => sum + value * value, 0) /
    (end - start);
  let floor = Infinity;
  for (let start = 0; start + 2205 <= samples.length; start += 1102)
    floor = Math.min(floor, power(start, start + 2205));
  return {
    floor: decibels(floor),
    loudness: decibels(power(0, samples.length)),
  };
}

const parsed = (await readdir(from)).flatMap((file) => {
  const match = /^([a-z]+[1-5])_(\p{Unified_Ideograph})\.flac$/u.exec(file);
  return match ? [{ file, syllable: match[1]!, spoken: match[2]! }] : [];
});
const bySyllable = new Map(
  parsed
    .sort((a, b) => b.file.localeCompare(a.file, 'en'))
    .map((entry) => [entry.syllable, entry]),
);
await mkdir(to, { recursive: true });
const queue = [...bySyllable.values()];
const clips: WeiGaoClip[] = [];
await Promise.all(
  Array.from({ length: 5 }, async () => {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const { file, syllable, spoken } = next;
      const source = join(from, file);
      const { floor, loudness } = await measure(source);
      const filter = [
        'highpass=f=60',
        // Light noise reduction, only where the background is audible.
        ...(floor > -56.9
          ? [`afftdn=nr=5:nf=${Math.min(-47, Math.round(floor + 1.5))}`]
          : []),
        // Quiet recordings are lowered less.
        `volume=${(-6 + Math.min(1.5, Math.max(0, (-19 - loudness) * 1.2))).toFixed(1)}dB`,
      ].join(',');
      const output = `wei-gao-${syllable}.mp3`;
      await run(
        ffmpeg,
        // The title keeps a syllable clip distinct from the approved clip that
        // teaches one character from the same recording.
        // prettier-ignore
        ['-v', 'error', '-y', '-i', source, '-af', filter, '-ac', '1', '-ar', '44100', '-b:a', '96k',
          '-map_metadata', '-1', '-metadata', `title=${syllable}`, join(to, output)],
      );
      clips.push({
        file: output,
        numbered: syllable.replaceAll('v', 'ü'),
        spoken,
        originLocator: 'audio/shtooka_balm_hsk1/' + file,
        originalSha256: sha256(await readFile(source)),
        processing: `${filter}; MP3 mono 44.1 kHz at 96 kbps; original timing`,
      });
    }
  }),
);
clips.sort((a, b) => a.numbered.localeCompare(b.numbered, 'en'));
await writeFile(
  join(to, 'wei-gao.json'),
  JSON.stringify(clips, null, 2) + '\n',
);
console.log(`Prepared ${clips.length} syllables.`);
