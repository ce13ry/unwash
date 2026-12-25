import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import {
  entityKinds,
  fileNames,
  levelsSchema,
  releaseFilesSchema,
  tracksSchema,
} from './schemas';
import { validateRelease } from './validate';

const compilerVersion = 1;
type Json =
  | null
  | boolean
  | string
  | number
  | Json[]
  | { [key: string]: Json | undefined };

export function canonical(value: Json): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    return (
      '{' +
      Object.keys(value)
        .sort()
        .flatMap((key) => {
          const item = value[key];
          return item === undefined
            ? []
            : [JSON.stringify(key) + ':' + canonical(item)];
        })
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(value);
}

export function sha256(value: string | Uint8Array) {
  return createHash('sha256').update(value).digest('hex');
}

function sortBy<T>(rows: readonly T[], key: (row: T) => string) {
  return [...rows].sort((a, b) =>
    key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0,
  );
}

async function readJson(file: string): Promise<unknown> {
  try {
    const input = new TextDecoder('utf-8', {
      fatal: true,
      ignoreBOM: true,
    }).decode(await readFile(file));
    return JSON.parse(input) as unknown;
  } catch (error) {
    throw new Error(`Cannot read ${file}: ${(error as Error).message}`, {
      cause: error,
    });
  }
}

function parse<T>(
  schema: z.ZodType<T>,
  input: unknown,
  fileName: (path: PropertyKey[]) => string,
) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new Error(
    result.error.issues
      .map((issue) => `${fileName(issue.path)}: ${issue.message}`)
      .join('\n'),
  );
}

export async function compileRelease(registry: string, directory: string) {
  const [tracksInput, levelsInput, ...inputs] = await Promise.all([
    readJson(join(registry, 'tracks.json')),
    readJson(join(registry, 'levels.json')),
    ...fileNames.map((name) => readJson(join(directory, name + '.json'))),
  ]);
  const tracks = parse(
    tracksSchema,
    tracksInput,
    (path) => 'tracks.json ' + path.join('.'),
  );
  const levels = parse(
    levelsSchema,
    levelsInput,
    (path) => 'levels.json ' + path.join('.'),
  );
  return compileFiles(
    tracks,
    levels,
    Object.fromEntries(fileNames.map((name, index) => [name, inputs[index]])),
  );
}

export function compileFiles(
  tracks: z.infer<typeof tracksSchema>,
  levels: z.infer<typeof levelsSchema>,
  input: unknown,
) {
  const files = parse(
    releaseFilesSchema,
    input,
    ([kind, ...path]) => `${String(kind)}.json ${path.join('.')}`,
  );
  const result = validateRelease(files, tracks, levels);
  if (result.errors.length) throw new Error(result.errors.join('\n'));
  const entities = {
    characters: sortBy(files.characters, (row) => row.id).map((row) => ({
      ...row,
      prerequisiteIds: [...row.prerequisiteIds].sort(),
    })),
    readings: sortBy(files.readings, (row) => row.id),
    compounds: sortBy(files.compounds, (row) => row.id).map((row) => ({
      ...row,
      cards: sortBy(row.cards, (card) => card.characterId),
    })),
    sentences: sortBy(files.sentences, (row) => row.id).map((row) => ({
      ...row,
      prerequisiteIds: [...row.prerequisiteIds].sort(),
    })),
    milestones: sortBy(files.milestones, (row) => row.id),
    audio: sortBy(files.audio, (row) => row.id).map((row) => ({
      ...row,
      review:
        row.review.status === 'approved'
          ? {
              ...row.review,
              uses: sortBy(row.review.uses, (use) => `${use.kind}/${use.id}`),
            }
          : row.review,
    })),
    placement: sortBy(files.placement, (row) => row.id),
    'legacy-hsk': sortBy(files['legacy-hsk'], (row) => row.id),
    sources: sortBy(files.sources, (row) => row.id).map((row) => ({
      ...row,
      rights:
        row.rights.status === 'cleared'
          ? { ...row.rights, channels: [...row.rights.channels].sort() }
          : row.rights,
    })),
  };
  const snapshot = {
    release: {
      ...files.release,
      files: [...files.release.files].sort(),
      sourceIds: [...files.release.sourceIds].sort(),
      levelCodes: [...files.release.levelCodes].sort(),
    },
    track: result.track!,
    levels: sortBy(result.trackLevels, (row) => row.code),
    week: files.week && {
      ...files.week,
      knownCharacterIds: [...files.week.knownCharacterIds].sort(),
    },
    ...entities,
  };
  const serialized = canonical(snapshot);
  return {
    compilerVersion,
    snapshot,
    hash: sha256(serialized),
    bytes: Buffer.byteLength(serialized),
    pending: result.pending,
  };
}

export type CompiledRelease = ReturnType<typeof compileFiles>;

export async function verifyLocalMedia(
  release: CompiledRelease,
  directory: string,
) {
  for (const asset of release.snapshot.audio) {
    const bytes = await readFile(join(directory, asset.key));
    if (bytes.length !== asset.bytes || sha256(bytes) !== asset.id) {
      throw new Error(
        `audio.json ${asset.id}: Local asset does not match its declared size and SHA-256.`,
      );
    }
  }
}

export function releaseDiff(
  candidate: CompiledRelease,
  parent?: CompiledRelease,
) {
  const { snapshot } = candidate;
  const expected = snapshot.release.parent;
  if (
    expected?.releaseId !== parent?.snapshot.release.releaseId ||
    expected?.hash !== parent?.hash ||
    (parent && parent.snapshot.track.code !== snapshot.track.code)
  ) {
    throw new Error(
      'Provide the exact same-track parent release ID and hash declared in release.json.',
    );
  }
  if (parent?.snapshot.release.version === snapshot.release.version) {
    throw new Error('A child release needs a distinct track version.');
  }

  type Change = {
    kind: string;
    id: string;
    action: 'add' | 'remove' | 'edit';
    fields: { path: string; before: Json; after: Json }[];
  };
  const changes: Change[] = [];
  function compareRows(
    kind: string,
    prior: Map<string, Json>,
    next: Map<string, Json>,
  ) {
    for (const id of [...new Set([...prior.keys(), ...next.keys()])].sort()) {
      const before = prior.get(id);
      const after = next.get(id);
      if (before === undefined || after === undefined) {
        changes.push({
          kind,
          id,
          action: before === undefined ? 'add' : 'remove',
          fields: [{ path: '', before: before ?? null, after: after ?? null }],
        });
        continue;
      }
      if (canonical(before) === canonical(after)) continue;
      const left = before as Record<string, Json>;
      const right = after as Record<string, Json>;
      const fields = [...new Set([...Object.keys(left), ...Object.keys(right)])]
        .sort()
        .filter(
          (key) =>
            canonical(left[key] ?? null) !== canonical(right[key] ?? null),
        )
        .map((path) => ({
          path,
          before: left[path] ?? null,
          after: right[path] ?? null,
        }));
      changes.push({ kind, id, action: 'edit', fields });
    }
  }
  for (const kind of entityKinds) {
    compareRows(
      kind,
      new Map(parent?.snapshot[kind].map((row) => [row.id, row])),
      new Map(snapshot[kind].map((row) => [row.id, row])),
    );
  }
  compareRows(
    'levels',
    new Map(parent?.snapshot.levels.map((row) => [row.code, row])),
    new Map(snapshot.levels.map((row) => [row.code, row])),
  );
  compareRows(
    'release',
    parent ? new Map([['manifest', parent.snapshot.release]]) : new Map(),
    new Map([['manifest', snapshot.release]]),
  );
  compareRows(
    'week',
    parent?.snapshot.week
      ? new Map([['walkthrough', parent.snapshot.week]])
      : new Map(),
    snapshot.week ? new Map([['walkthrough', snapshot.week]]) : new Map(),
  );

  const levels = snapshot.levels.map((level) => ({
    code: level.code,
    characters: snapshot.characters.filter((row) => row.level === level.code)
      .length,
    sentences: snapshot.sentences.filter((row) => row.level === level.code)
      .length,
  }));
  const report = {
    compilerVersion,
    releaseId: snapshot.release.releaseId,
    track: snapshot.track.code,
    version: snapshot.release.version,
    candidateHash: candidate.hash,
    snapshotBytes: candidate.bytes,
    parentHash: parent?.hash ?? null,
    counts: Object.fromEntries(
      entityKinds.map((kind) => [kind, snapshot[kind].length]),
    ),
    audioBytes: snapshot.audio.reduce((total, asset) => total + asset.bytes, 0),
    levels,
    pending: candidate.pending,
    changes,
  };
  return { ...report, reportHash: sha256(canonical(report)) };
}
