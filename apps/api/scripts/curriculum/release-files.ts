// Builds the compressed release files for R2, or checks the uploaded ones.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import { downloadRelease, releaseFileKey } from '../../src/release-file';
import { canonical, compileRelease } from './compile';
import {
  approvedReleases,
  approvedTraditionalReleases,
  firstRelease,
} from './published';

const registry = fileURLToPath(
  new URL('../../../../curriculum/', import.meta.url),
);
const compress = promisify(brotliCompress);
const { values } = parseArgs({
  options: { out: { type: 'string' }, check: { type: 'boolean' } },
});
if (Boolean(values.out) === Boolean(values.check))
  throw new Error('Pass --out <folder> to build the files, or --check.');

const directories = [
  ...[firstRelease, ...approvedReleases.map(({ version }) => version)].map(
    (version) => join('mandarin-simplified', version),
  ),
  ...approvedTraditionalReleases.map(({ version }) =>
    join('mandarin-traditional', version),
  ),
];

for (const directory of directories) {
  const { hash, snapshot } = await compileRelease(
    registry,
    join(registry, 'releases', directory),
  );
  const key = releaseFileKey(hash);
  if (values.check) {
    try {
      await downloadRelease(hash);
      console.log(`OK      ${directory}`);
    } catch (error) {
      console.log(
        `FAILED  ${directory}: ${error instanceof Error ? error.message : error}`,
      );
      process.exitCode = 1;
    }
    continue;
  }
  const content = Buffer.from(canonical(snapshot));
  const file = await compress(content, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 9,
      [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: content.length,
    },
  });
  // The folder can be anywhere, so resolve it from where pnpm was started.
  const path = join(resolve(process.env.INIT_CWD ?? '.', values.out!), key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, file);
  console.log(`${directory}: ${key} (${file.length} bytes)`);
}
