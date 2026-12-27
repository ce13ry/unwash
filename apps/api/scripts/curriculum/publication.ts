import { z } from 'zod';
import { v7 } from 'uuid';
import type { Pool, PoolClient } from 'pg';
import {
  canonical,
  releaseDiff,
  verifyLocalMedia,
  type CompiledRelease,
} from './compile';

const hash = z.string().regex(/^[0-9a-f]{64}$/);
export const approvalSchema = z.strictObject({
  reviewer: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  reviewedAt: z.iso.datetime(),
  compilerVersion: z.literal(1),
  candidateHash: hash,
  reportHash: hash,
  parentHash: hash.nullable(),
  expectedActiveReleaseId: z.uuid().nullable(),
  activate: z.boolean(),
});
type Approval = z.infer<typeof approvalSchema>;

type ReleaseRow = {
  id: string;
  track_id: string;
  version: string;
  published_at: Date;
  content_hash: string | null;
  publication_evidence: Approval | null;
};

async function transaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role unwash_publisher');
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function lockTrack(client: PoolClient, track: string) {
  await client.query(
    "select pg_advisory_xact_lock(hashtext('unwash curriculum'), hashtext($1))",
    [track],
  );
}
async function findTrack(client: PoolClient, code: string) {
  const {
    rows: [track],
  } = await client.query<{ id: string; language_tag: string }>(
    'select id, language_tag from unwash.tracks where code = $1',
    [code],
  );
  return track;
}
async function currentPointer(client: PoolClient, trackId: string) {
  const {
    rows: [pointer],
  } = await client.query<{ release_id: string }>(
    'select release_id from unwash.active_curriculum_releases where track_id = $1',
    [trackId],
  );
  return pointer?.release_id ?? null;
}
async function activate(
  client: PoolClient,
  trackId: string,
  releaseId: string,
) {
  await client.query(
    `
    insert into unwash.active_curriculum_releases (track_id, release_id)
    values ($1, $2) on conflict (track_id) do update set release_id = excluded.release_id
  `,
    [trackId, releaseId],
  );
}

export async function publishRelease(
  pool: Pool,
  candidate: CompiledRelease,
  approvalInput: unknown,
  mediaDirectory: string,
  parent?: CompiledRelease,
) {
  const approval = approvalSchema.parse(approvalInput);
  const report = releaseDiff(candidate, parent);
  const { snapshot } = candidate;
  const { releaseId, version } = snapshot.release;
  if (snapshot.release.intent === 'preview')
    throw new Error('Preview content cannot be published.');
  if (candidate.pending.length)
    throw new Error(
      'Resolve every pending content, rights and pronunciation review before publication.',
    );
  if (
    report.candidateHash !== approval.candidateHash ||
    report.reportHash !== approval.reportHash ||
    report.compilerVersion !== approval.compilerVersion ||
    report.parentHash !== approval.parentHash
  ) {
    throw new Error('Approval does not match the compiled release and diff.');
  }
  await verifyLocalMedia(candidate, mediaDirectory);
  return transaction(pool, async (client) => {
    await lockTrack(client, snapshot.track.code);
    const track = await findTrack(client, snapshot.track.code);
    const trackId = track?.id ?? v7();
    if (track && track.language_tag !== snapshot.track.languageTag)
      throw new Error('Track metadata conflict.');

    const { rows: existing } = await client.query<ReleaseRow>(
      `
      select id, track_id, version, published_at, content_hash, publication_evidence
      from unwash.curriculum_releases where id = $1 or (track_id = $2 and version = $3)
    `,
      [releaseId, trackId, version],
    );
    if (existing.length) {
      const row = existing[0]!;
      if (
        existing.length !== 1 ||
        row.id !== releaseId ||
        row.track_id !== trackId ||
        row.version !== version ||
        row.content_hash !== candidate.hash ||
        row.publication_evidence === null ||
        canonical(row.publication_evidence) !== canonical(approval)
      ) {
        throw new Error('Conflicting release identity, content, or approval.');
      }
      return { releaseId, publishedAt: row.published_at, replay: true };
    }

    const {
      rows: [head],
    } = await client.query<{ id: string; content_hash: string }>(
      `
      select id, content_hash from unwash.curriculum_releases
      where track_id = $1 and snapshot is not null
      order by published_at desc, id desc limit 1
    `,
      [trackId],
    );
    if (
      (head?.id ?? null) !== (snapshot.release.parent?.releaseId ?? null) ||
      (head?.content_hash ?? null) !== approval.parentHash ||
      (await currentPointer(client, trackId)) !==
        approval.expectedActiveReleaseId
    ) {
      throw new Error(
        'The approved parent or active release changed before publication.',
      );
    }

    if (!track) {
      await client.query(
        'insert into unwash.tracks (id, code, language_tag) values ($1, $2, $3)',
        [trackId, snapshot.track.code, snapshot.track.languageTag],
      );
    }
    for (const level of snapshot.levels) {
      const { rows: existingLevels } = await client.query<{
        ordinal: number;
        code: string;
        label: string;
      }>(
        `
        select ordinal, code, label from unwash.levels where track_id = $1 and (ordinal = $2 or code = $3)
      `,
        [trackId, level.ordinal, level.code],
      );
      const current = existingLevels[0];
      if (
        existingLevels.length > 1 ||
        (current &&
          (current.ordinal !== level.ordinal ||
            current.code !== level.code ||
            current.label !== level.label))
      ) {
        throw new Error(`Level metadata conflict for ${level.code}.`);
      }
      if (!current) {
        await client.query(
          'insert into unwash.levels (track_id, ordinal, code, label) values ($1, $2, $3, $4)',
          [trackId, level.ordinal, level.code, level.label],
        );
      }
    }
    const {
      rows: [published],
    } = await client.query<{ published_at: Date }>(
      `
      insert into unwash.curriculum_releases (id, track_id, version, published_at, snapshot, content_hash, publication_evidence)
      values ($1, $2, $3, clock_timestamp(), $4, $5, $6) returning published_at
    `,
      [releaseId, trackId, version, snapshot, candidate.hash, approval],
    );
    if (approval.activate) await activate(client, trackId, releaseId);
    return { releaseId, publishedAt: published!.published_at, replay: false };
  });
}

export async function selectRelease(
  connection: Pool | PoolClient,
  trackCode: string,
  assignedReleaseId?: string,
) {
  const {
    rows: [row],
  } = await connection.query<{
    id: string;
    snapshot: CompiledRelease['snapshot'];
  }>(
    `
    select release.id, release.snapshot
    from unwash.tracks as track
    left join unwash.active_curriculum_releases as active on active.track_id = track.id
    join unwash.curriculum_releases as release
      on release.track_id = track.id and release.id = coalesce($2::uuid, active.release_id)
    where track.code = $1 and release.snapshot is not null
  `,
    [trackCode, assignedReleaseId ?? null],
  );
  return row
    ? { status: 'available' as const, ...row }
    : { status: 'curriculum-unavailable' as const };
}

export async function repointRelease(
  pool: Pool,
  trackCode: string,
  expected: string | null,
  target: string,
) {
  await transaction(pool, async (client) => {
    await lockTrack(client, trackCode);
    const track = await findTrack(client, trackCode);
    if (!track || (await currentPointer(client, track.id)) !== expected) {
      throw new Error('The expected active release changed before activation.');
    }
    await activate(client, track.id, target);
  });
}
