import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compileFiles,
  compileRelease,
  releaseDiff,
  sha256,
  verifyLocalMedia,
} from './compile';
import { compileHskPreview, hskPreviewSources } from './hsk-preview';
import { hskReleaseFiles, hskReleaseVersion } from './hsk-release';
import { fileNames, levelsSchema, tracksSchema } from './schemas';

const registry = fileURLToPath(
  new URL('../../../../curriculum/', import.meta.url),
);
const releases = join(registry, 'releases', 'mandarin-simplified');
const media = join(registry, 'media');

async function readRegistry(name: string): Promise<unknown> {
  return JSON.parse(await readFile(join(registry, name), 'utf8'));
}

/** One record per line keeps the files small and their changes readable. */
function serialize(value: unknown) {
  return Array.isArray(value)
    ? '[\n' + value.map((row) => JSON.stringify(row)).join(',\n') + '\n]\n'
    : JSON.stringify(value, null, 2) + '\n';
}

const paths = hskPreviewSources(process.env);
if (!paths?.sentences || !paths.audio)
  throw new Error(
    'Set the HSK inventory, dictionary, frequency, sentence and audio paths.',
  );
const parent = await compileRelease(registry, join(releases, 'hsk-1-6-v1'));
const files = hskReleaseFiles(await compileHskPreview(registry, paths), parent);
const release = compileFiles(
  tracksSchema.parse(await readRegistry('tracks.json')),
  levelsSchema.parse(await readRegistry('levels.json')),
  files,
);
if (release.pending.length)
  throw new Error('Unreviewed content:\n' + release.pending.join('\n'));

const clips = new Map<string, string>();
for (const file of await readdir(paths.audio))
  if (file.endsWith('.mp3')) {
    const path = join(paths.audio, file);
    clips.set(sha256(await readFile(path)), path);
  }
await mkdir(join(media, 'pronunciation', 'sha256'), { recursive: true });
for (const { id, key } of release.snapshot.audio) {
  const clip = clips.get(id);
  if (clip) await copyFile(clip, join(media, key));
}
await verifyLocalMedia(release, media);

const directory = join(releases, hskReleaseVersion);
await mkdir(directory, { recursive: true });
for (const name of fileNames)
  await writeFile(join(directory, name + '.json'), serialize(files[name]));
const stored = await compileRelease(registry, directory);
if (stored.hash !== release.hash)
  throw new Error('The stored release differs from the one just built.');
const report = releaseDiff(stored, parent);
console.log(`Stored ${hskReleaseVersion} (${stored.bytes} bytes)`);
console.log(`Candidate ${report.candidateHash}`);
console.log(`Report    ${report.reportHash}`);
