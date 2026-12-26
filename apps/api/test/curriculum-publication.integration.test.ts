import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import {
  compileFiles,
  releaseDiff,
  sha256,
} from '../scripts/curriculum/compile';
import {
  publishRelease,
  repointRelease,
  selectRelease,
} from '../scripts/curriculum/publication';
import {
  fileNames,
  levelsSchema,
  releaseFilesSchema,
  tracksSchema,
} from '../scripts/curriculum/schemas';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { disposableDatabase, testDatabaseUrl } from './database-fixtures';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const migrations = await loadMigrations();
const readJson = async (path: string) =>
  JSON.parse(await readFile(path, 'utf8')) as unknown;

async function reviewInputs(directory: string) {
  const [tracks, levels, ...data] = await Promise.all([
    readJson(join(root, 'tracks.json')),
    readJson(join(root, 'levels.json')),
    ...fileNames.map((name) =>
      readJson(
        join(
          root,
          'releases',
          'mandarin-simplified',
          's04-transit-v1',
          `${name}.json`,
        ),
      ),
    ),
  ]);
  const files = releaseFilesSchema.parse(
    Object.fromEntries(fileNames.map((name, i) => [name, data[i]])),
  );
  for (const source of files.sources) {
    if (source.id === 'unwash-s04-original-draft') {
      source.rights = {
        status: 'cleared',
        permittedUse: 'Disposable test only',
        evidenceRef: 'test-only',
        channels: ['repository', 'app', 'public-media'],
      };
    }
  }
  files.audio = [];
  for (const reading of files.readings) {
    const bytes = Buffer.from('disposable test asset ' + reading.id);
    const hash = sha256(bytes);
    const key = `pronunciation/sha256/${hash}.mp3`;
    const local = join(directory, key);
    await mkdir(dirname(local), { recursive: true });
    await writeFile(local, bytes);
    reading.audioId = hash;
    const glyph = files.characters.find(
      (row) => row.id === reading.characterId,
    )!.glyph;
    files.audio.push({
      id: hash,
      key,
      mimeType: 'audio/mpeg',
      bytes: bytes.length,
      durationMs: 1,
      source: 'recording',
      providerOrSpeaker: 'test-only',
      voiceVersion: 'fixture',
      modelVersion: 'test-only',
      locale: 'cmn',
      targetText: glyph,
      numbered: reading.numbered,
      prompt: glyph,
      inputFingerprint: hash,
      sourceId: reading.sourceId,
      review: {
        status: 'approved',
        reviewer: 'test-only',
        reviewedAt: '2026-12-24T00:00:00Z',
        uses: [{ kind: 'reading', id: reading.id }],
      },
    });
  }
  return {
    files,
    tracks: tracksSchema.parse(tracks),
    levels: levelsSchema.parse(levels),
  };
}

function approved(
  report: ReturnType<typeof releaseDiff>,
  expectedActiveReleaseId: string | null,
) {
  const { compilerVersion, candidateHash, reportHash, parentHash } = report;
  return {
    reviewer: 'test-only',
    reviewedAt: '2026-12-24T00:00:00Z',
    compilerVersion,
    candidateHash,
    reportHash,
    parentHash,
    activate: true,
    expectedActiveReleaseId,
  };
}

describe.runIf(Boolean(testDatabaseUrl))(
  'S04 publication on disposable PostgreSQL',
  () => {
    it('preserves legacy rows and enforces immutable published content and scoped runtime access', async () => {
      const db = await disposableDatabase();
      const legacy = '019b54a0-2000-7000-8000-000000000410';
      const track = '019b54a0-2000-7000-8000-000000000411';
      const runtime = await db.pool.connect();
      try {
        await runMigrations(
          db.connection,
          migrations.filter(({ id }) => id < 6),
        );
        await db.pool.query(
          "insert into unwash.tracks(id, code, language_tag) values ($1, 'mandarin-simplified', 'zh-Hans')",
          [track],
        );
        await db.pool.query(
          "insert into unwash.curriculum_releases (id, track_id, version) values ($1, $2, 'legacy')",
          [legacy, track],
        );
        await runMigrations(db.connection, migrations);
        const stored = await db.pool.query(
          'select id, snapshot from unwash.curriculum_releases where id = $1',
          [legacy],
        );
        expect(stored.rows).toEqual([{ id: legacy, snapshot: null }]);
        await expect(
          db.pool.query(
            "insert into unwash.curriculum_releases (id, track_id, version) values ($1, $2, 'new')",
            ['019b54a0-2000-7000-8000-000000000412', track],
          ),
        ).rejects.toThrow('require a snapshot');
        await expect(
          repointRelease(db.pool, 'mandarin-simplified', null, legacy),
        ).rejects.toThrow('must have content');
        await expect(
          selectRelease(db.pool, 'mandarin-simplified'),
        ).resolves.toEqual({ status: 'curriculum-unavailable' });
        await expect(
          db.pool.query(
            "update unwash.curriculum_releases set snapshot = '{}' where id = $1",
            [legacy],
          ),
        ).rejects.toThrow('immutable');
        await expect(
          db.pool.query(
            'delete from unwash.curriculum_releases where id = $1',
            [legacy],
          ),
        ).rejects.toThrow('immutable');
        await runtime.query('set role unwash_api');
        await expect(
          runtime.query('select * from unwash.active_curriculum_releases'),
        ).resolves.toMatchObject({ rowCount: 0 });
        await expect(
          runtime.query('truncate unwash.active_curriculum_releases'),
        ).rejects.toThrow('permission denied');
        await expect(
          runtime.query('delete from unwash.curriculum_releases'),
        ).rejects.toThrow('permission denied');
      } finally {
        runtime.release(true);
        await db.close();
      }
    });

    it('rolls back a failed activation and supports concurrent reimport and historical reads', async () => {
      const db = await disposableDatabase();
      const media = await mkdtemp(join(tmpdir(), 'unwash-s04-publication-'));
      try {
        await runMigrations(db.connection, migrations);
        const { files, tracks, levels } = await reviewInputs(media);
        const first = compileFiles(tracks, levels, files);
        const id = first.snapshot.release.releaseId;
        const approval = approved(releaseDiff(first), null);
        await db.pool.query(`
        create function unwash.fail_s04_test() returns trigger language plpgsql as $$
        begin raise exception 'injected activation failure'; end; $$;
        create trigger fail_s04 before insert on unwash.active_curriculum_releases
          for each row execute function unwash.fail_s04_test()
      `);
        await expect(
          publishRelease(db.pool, first, approval, media),
        ).rejects.toThrow('injected activation failure');
        for (const table of [
          'tracks',
          'levels',
          'curriculum_releases',
          'active_curriculum_releases',
        ]) {
          expect(
            (await db.pool.query(`select 1 from unwash.${table}`)).rowCount,
          ).toBe(0);
        }
        await db.pool.query(
          'drop trigger fail_s04 on unwash.active_curriculum_releases',
        );
        const receipts = await Promise.all([
          publishRelease(db.pool, first, approval, media),
          publishRelease(db.pool, first, approval, media),
        ]);
        expect(receipts.map((receipt) => receipt.replay).sort()).toEqual([
          false,
          true,
        ]);
        const track = first.snapshot.track.code;
        expect(await selectRelease(db.pool, track)).toMatchObject({
          status: 'available',
          id,
        });

        files.release.releaseId = '019b54a0-2000-7000-8000-000000000498';
        files.release.parent = { releaseId: id, hash: first.hash };
        files.release.version = 'review-next';
        const second = compileFiles(tracks, levels, files);
        const next = second.snapshot.release.releaseId;
        await publishRelease(
          db.pool,
          second,
          approved(releaseDiff(second, first), id),
          media,
          first,
        );
        await expect(
          publishRelease(db.pool, first, approval, media),
        ).resolves.toMatchObject({ replay: true, releaseId: id });
        await expect(
          publishRelease(
            db.pool,
            first,
            { ...approval, reviewer: 'different' },
            media,
          ),
        ).rejects.toThrow('Conflicting');
        expect(await selectRelease(db.pool, track)).toMatchObject({ id: next });
        expect(await selectRelease(db.pool, track, id)).toMatchObject({ id });
        expect(
          await selectRelease(db.pool, 'mandarin-traditional', id),
        ).toEqual({ status: 'curriculum-unavailable' });
        await repointRelease(db.pool, track, next, id);
        expect(await selectRelease(db.pool, track)).toMatchObject({ id });
        expect(await selectRelease(db.pool, track, next)).toMatchObject({
          id: next,
        });
      } finally {
        await rm(media, { recursive: true, force: true });
        await db.close();
      }
    });
  },
);
