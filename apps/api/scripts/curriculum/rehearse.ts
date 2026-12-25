import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Pool } from 'pg';
import { migrationConnection } from '../migration-runner';
import { compileRelease } from './compile';
import { publishRelease } from './publication';

const versionPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const databaseName = /^\/unwash_s04_[a-f0-9]{32}$/;
const registry = fileURLToPath(
  new URL('../../../../curriculum/', import.meta.url),
);

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      parent: { type: 'string' },
      approval: { type: 'string' },
      'media-dir': { type: 'string' },
    },
  });
  const [track, version] = positionals;
  if (
    positionals.length !== 2 ||
    !track ||
    !/^mandarin-(simplified|traditional)$/.test(track) ||
    !version ||
    !versionPattern.test(version) ||
    (values.parent && !versionPattern.test(values.parent)) ||
    !values.approval ||
    !values['media-dir']
  ) {
    throw new Error(
      'Usage: curriculum:rehearse <track> <version> --approval <file> --media-dir <path> [--parent <version>]',
    );
  }
  const target = process.env.S04_REHEARSAL_DATABASE_URL;
  if (!target)
    throw new Error(
      'Set S04_REHEARSAL_DATABASE_URL to the marked disposable PostgreSQL database.',
    );
  const url = new URL(target);
  if (
    !['127.0.0.1', '[::1]'].includes(url.hostname) ||
    !databaseName.test(url.pathname)
  ) {
    throw new Error(
      'Curriculum rehearsal requires a disposable loopback database.',
    );
  }
  const pool = new Pool(migrationConnection(target));
  try {
    const {
      rows: [database],
    } = await pool.query<{ allowed: boolean }>(`
      select current_setting('unwash.s04_rehearsal', true) = 'on'
        and current_setting('server_version_num')::int between 170000 and 179999 as allowed
    `);
    if (!database?.allowed)
      throw new Error('The database has not been marked for S04 rehearsal.');
    const root = join(registry, 'releases', track);
    const candidate = await compileRelease(registry, join(root, version));
    const parent = values.parent
      ? await compileRelease(registry, join(root, values.parent))
      : undefined;
    if (
      candidate.snapshot.release.trackCode !== track ||
      candidate.snapshot.release.version !== version ||
      (parent && parent.snapshot.release.version !== values.parent)
    ) {
      throw new Error('Release identities must match their directories.');
    }
    const approval: unknown = JSON.parse(
      await readFile(values.approval, 'utf8'),
    );
    console.log(
      JSON.stringify(
        await publishRelease(
          pool,
          candidate,
          approval,
          values['media-dir'],
          parent,
        ),
      ),
    );
  } finally {
    await pool.end();
  }
} catch (error) {
  const message =
    error instanceof Error ? error.message : 'Curriculum rehearsal failed.';
  console.error(
    message.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[database URL]'),
  );
  process.exitCode = 1;
}
