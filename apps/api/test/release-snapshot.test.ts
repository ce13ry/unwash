import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createHash } from 'node:crypto';
import { brotliCompressSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadRelease, releaseFileKey } from '../src/release-file';
import { createSnapshotLoader } from '../src/release-snapshot';

const content = JSON.stringify({ release: { version: 'test' }, note: '车' });
const hash = createHash('sha256').update(content).digest('hex');
const file = brotliCompressSync(content);

/** Counts reads of the small hash column and of the whole snapshot. */
function fakeDatabase(known = true) {
  const reads = { hash: 0, snapshot: 0 };
  const database = {
    async execute(query: { queryChunks: { value?: string[] }[] }) {
      const text = query.queryChunks.map(({ value }) => value ?? '').join('');
      const kind = text.includes('content_hash') ? 'hash' : 'snapshot';
      reads[kind]++;
      if (!known) return { rows: [] };
      return {
        rows: [kind === 'hash' ? { hash } : { snapshot: { from: 'database' } }],
      };
    },
  } as unknown as NodePgDatabase;
  return { database, reads };
}

afterEach(() => vi.restoreAllMocks());

describe('release file', () => {
  const reply = (body: string | Uint8Array<ArrayBuffer>, status = 200) =>
    vi.fn<typeof fetch>(async () => new Response(body, { status }));

  it('returns content that matches its hash', async () => {
    const send = reply(file);
    expect(await downloadRelease(hash, send)).toEqual(JSON.parse(content));
    expect(send.mock.calls[0]![0]).toBe(
      'https://unwash-audio.ubcguessr.com/' + releaseFileKey(hash),
    );
  });

  it.each([
    ['a missing file', reply('Not found', 404), 'HTTP 404'],
    ['other content', reply(brotliCompressSync('{}')), 'content hash'],
    ['a damaged file', reply(file.subarray(0, 20)), ''],
  ])('rejects %s', async (_, send, message) => {
    await expect(downloadRelease(hash, send)).rejects.toThrow(message);
  });
});

describe('release snapshots', () => {
  it('shares one download and never reads the snapshot from the database', async () => {
    const { database, reads } = fakeDatabase();
    const download = vi.fn(async () => ({ from: 'r2' }));
    const load = createSnapshotLoader(download);
    const loaded = await Promise.all([
      load(database, 'a'),
      load(database, 'a'),
      load(database, 'a'),
    ]);
    expect(loaded).toEqual(Array(3).fill({ from: 'r2' }));
    await load(database, 'a');
    expect(download).toHaveBeenCalledTimes(1);
    expect(reads).toEqual({ hash: 1, snapshot: 0 });
  });

  it('falls back to the database once and reports it', async () => {
    const log = vi.spyOn(console, 'error').mockReturnValue();
    const { database, reads } = fakeDatabase();
    const load = createSnapshotLoader(async () => {
      throw new Error('R2 is down');
    });
    expect(await load(database, 'a')).toEqual({ from: 'database' });
    expect(await load(database, 'a')).toEqual({ from: 'database' });
    expect(reads.snapshot).toBe(1);
    expect(log.mock.calls).toEqual([
      [
        JSON.stringify({
          code: 'RELEASE_FILE_FALLBACK',
          hash,
          reason: 'R2 is down',
        }),
      ],
    ]);
  });

  it('does not pass one request’s failure to another', async () => {
    const { database } = fakeDatabase();
    const broken = {
      execute: async () => {
        throw new Error('Connection lost');
      },
    } as unknown as NodePgDatabase;
    const load = createSnapshotLoader();
    const [first, second] = await Promise.allSettled([
      load(broken, 'a'),
      load(database, 'a'),
    ]);
    expect(first.status).toBe('rejected');
    expect(second).toMatchObject({ value: { from: 'database' } });
  });

  it('does not remember a missing release', async () => {
    const load = createSnapshotLoader(async () => ({ from: 'r2' }));
    expect(await load(fakeDatabase(false).database, 'a')).toBeUndefined();
    expect(await load(fakeDatabase().database, 'a')).toEqual({ from: 'r2' });
  });
});
