import { randomUUID } from 'node:crypto';
import { Client, Pool } from 'pg';
import { migrationConnection } from '../scripts/migration-runner';

export const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl && process.env.CI) {
  throw new Error(
    'CI requires TEST_DATABASE_URL for the PostgreSQL integration suite.',
  );
}

export function disposableConnection(value: string) {
  const url = new URL(value);
  if (!['127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error(
      'Database integration tests require a disposable loopback service.',
    );
  }
  return migrationConnection(value);
}

export async function disposableDatabase(serviceUrl = testDatabaseUrl!) {
  const config = disposableConnection(serviceUrl);
  const admin = new Client(config);
  const name = 'unwash_s02_' + randomUUID().replaceAll('-', '');
  const url = new URL(serviceUrl);
  url.pathname = '/' + name;
  const connection = disposableConnection(url.toString());
  const pool = new Pool(connection);
  const githubRunId =
    process.env.GITHUB_ACTIONS === 'true'
      ? process.env.GITHUB_RUN_ID
      : undefined;
  await admin.connect();
  try {
    const {
      rows: [server],
    } = await admin.query<{ disposable: boolean }>(
      `select current_setting('server_version_num')::int between 170000 and 179999
        and (inet_server_addr() in (inet '127.0.0.1', inet '::1')
          or current_setting('unwash.test_run_id', true) = $1) as disposable`,
      [githubRunId ?? null],
    );
    if (!server?.disposable)
      throw new Error(
        'Expected a loopback or workflow-marked PostgreSQL 17 service.',
      );
    await admin.query(`create database "${name}" template template0`);
  } catch (error) {
    await admin.end();
    throw error;
  }
  return {
    connection,
    url: url.toString(),
    pool,
    async close(afterDrop?: (admin: Client) => Promise<void>) {
      try {
        await pool.end();
        await admin.query(`drop database "${name}"`);
        await afterDrop?.(admin);
      } finally {
        await admin.end();
      }
    },
  };
}

export const fixture = {
  simplified: '018cc251-f400-7000-8000-000000000001',
  traditional: '018cc251-f400-7000-8000-000000000002',
  learner: '018cc251-f400-7000-8000-000000000003',
  otherLearner: '018cc251-f400-7000-8000-000000000004',
  deletedLearner: '018cc251-f400-7000-8000-000000000005',
  simplifiedRelease: '018cc251-f400-7000-8000-000000000006',
  traditionalRelease: '018cc251-f400-7000-8000-000000000007',
} as const;

export async function seedFoundation(pool: Pool) {
  const f = fixture;
  await pool.query(`
    insert into unwash.tracks(id, code, language_tag) values
      ('${f.simplified}', 'mandarin-simplified', 'zh-Hans'),
      ('${f.traditional}', 'mandarin-traditional', 'zh-Hant');
    insert into unwash.levels(track_id, ordinal, code, label) values
      ('${f.simplified}', 1, 'fixture-one', 'Fixture 1'),
      ('${f.simplified}', 2, 'fixture-two', 'Fixture 2'),
      ('${f.traditional}', 1, 'fixture-one', 'Fixture 1');
    insert into unwash.users(id, clerk_user_id, deleted_at) values
      ('${f.learner}', 'user_fixture_one', null),
      ('${f.otherLearner}', 'user_fixture_two', null),
      ('${f.deletedLearner}', 'user_fixture_deleted', now());
    insert into unwash.learning_profiles(user_id, track_id, pronunciation_system, daily_bundle_size) values
      ('${f.learner}', '${f.simplified}', 'pinyin', 5),
      ('${f.otherLearner}', '${f.traditional}', 'zhuyin', 5);
    insert into unwash.curriculum_releases(id, track_id, version, snapshot, content_hash, publication_evidence)
    select id::uuid, track_id::uuid, 'fixture.1',
      jsonb_build_object('release', jsonb_build_object('schemaVersion', 1, 'releaseId', id, 'version', 'fixture.1')),
      repeat('a', 64), jsonb_build_object('candidateHash', repeat('a', 64), 'reportHash', repeat('b', 64), 'reviewer', 'test')
    from (values
      ('${f.simplifiedRelease}', '${f.simplified}'),
      ('${f.traditionalRelease}', '${f.traditional}')
    ) as releases(id, track_id);
  `);
}
