import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { z } from 'zod';
import { compileRelease, releaseDiff, verifyLocalMedia } from './compile';
import { releaseFilesSchema, levelsSchema, tracksSchema } from './schemas';

const registry = fileURLToPath(
  new URL('../../../../curriculum/', import.meta.url),
);

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      parent: { type: 'string' },
      'media-dir': { type: 'string' },
      json: { type: 'boolean' },
      'require-approvals': { type: 'boolean' },
    },
  });
  const [track, version] = positionals;
  if (track === 'schema' && version && positionals.length === 2) {
    const name = version.replace(/\.json$/, '');
    const schemas: Record<string, z.ZodType> = {
      ...releaseFilesSchema.shape,
      tracks: tracksSchema,
      levels: levelsSchema,
    };
    const schema = Object.hasOwn(schemas, name) && schemas[name];
    if (!schema) throw new Error('Choose a curriculum JSON file name.');
    console.log(JSON.stringify(z.toJSONSchema(schema), null, 2));
  } else {
    if (
      positionals.length !== 2 ||
      !track ||
      !version ||
      !/^mandarin-(simplified|traditional)$/.test(track) ||
      !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(version) ||
      (values.parent !== undefined &&
        !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(values.parent))
    ) {
      throw new Error(
        'Usage: curriculum:check <track> <version> [--parent <version>] [--media-dir <path>] [--json] [--require-approvals]\n' +
          '       curriculum:check schema <file>',
      );
    }
    const directory = join(registry, 'releases', track);
    const candidate = await compileRelease(registry, join(directory, version));
    const parent =
      values.parent &&
      (await compileRelease(registry, join(directory, values.parent)));
    if (
      candidate.snapshot.release.trackCode !== track ||
      candidate.snapshot.release.version !== version ||
      (parent &&
        (parent.snapshot.release.trackCode !== track ||
          parent.snapshot.release.version !== values.parent))
    ) {
      throw new Error(
        'Release and parent manifest identities must match their directories.',
      );
    }
    const report = releaseDiff(candidate, parent || undefined);
    const mediaDir = values['media-dir'];
    if (mediaDir) await verifyLocalMedia(candidate, mediaDir);
    if (
      values['require-approvals'] &&
      candidate.snapshot.audio.length &&
      !mediaDir
    ) {
      throw new Error(
        'Pass --media-dir to verify the final audio files when requiring approvals.',
      );
    }
    if (values.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`${report.track} ${report.version}`);
      console.log(
        `Snapshot ${report.candidateHash} (${report.snapshotBytes} bytes)`,
      );
      console.log(`Report   ${report.reportHash}`);
      console.log(
        Object.entries(report.counts)
          .map(([kind, count]) => `${kind} ${count}`)
          .join(', '),
      );
      for (const level of report.levels) {
        console.log(
          `${level.code}: ${level.characters} characters, ${level.sentences} sentences`,
        );
      }
      for (const change of report.changes) {
        console.log(`${change.action} ${change.kind}/${change.id}`);
        for (const field of change.fields) {
          if (field.path)
            console.log(
              `  ${field.path}: ${JSON.stringify(field.before)} → ${JSON.stringify(field.after)}`,
            );
        }
      }
      for (const warning of report.pending) console.log(`Pending: ${warning}`);
    }
    if (values['require-approvals'] && report.pending.length)
      process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
