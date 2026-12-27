import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { purgeConfirmedAccount, tombstoneUser } from '../src/accounts';
import { createApp } from '../src/app';
import {
  disposableDatabase,
  seedFoundation,
  testDatabaseUrl,
  fixture,
} from './database-fixtures';

const targetUrl = process.env.TEST_RESTORE_DATABASE_URL;
if (!testDatabaseUrl || !targetUrl)
  throw new Error(
    'Set TEST_DATABASE_URL and TEST_RESTORE_DATABASE_URL to isolated PostgreSQL 17 clusters.',
  );
if (
  (new URL(testDatabaseUrl).port || '5432') ===
  (new URL(targetUrl).port || '5432')
)
  throw new Error(
    'Use distinct loopback ports to verify recovery with independent cluster roles.',
  );

const version = process.platform === 'win32' ? '.exe' : '';
const binary = (name: string) =>
  process.env.PG_RESTORE_BIN
    ? join(process.env.PG_RESTORE_BIN, name + version)
    : name + version;

function pgTool(
  name: string,
  args: string[],
  { url, input }: { url?: string; input?: Buffer } = {},
) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !key.toUpperCase().startsWith('PG'),
    ),
  );
  if (url) {
    const connection = new URL(url);
    args = [
      ...args,
      '--no-password',
      '--host',
      connection.hostname.replace(/^\[|\]$/gu, ''),
      '--port',
      connection.port || '5432',
      '--username',
      decodeURIComponent(connection.username),
      '--dbname',
      connection.pathname.slice(1),
    ];
    if (connection.password)
      env.PGPASSWORD = decodeURIComponent(connection.password);
  }
  return execFileSync(binary(name), args, {
    env,
    input,
    timeout: 60_000,
    maxBuffer: 64 * 1024 * 1024,
  });
}

function currentUserArchive(mode: 'Protect' | 'Unprotect', input: Buffer) {
  return execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `$ErrorActionPreference = 'Stop'
     Add-Type -AssemblyName System.Security
     $buffer = New-Object System.IO.MemoryStream
     [Console]::OpenStandardInput().CopyTo($buffer)
     $bytes = [Security.Cryptography.ProtectedData]::${mode}(
       $buffer.ToArray(), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
     [Console]::OpenStandardOutput().Write($bytes, 0, $bytes.Length)`,
    ],
    { input, timeout: 30_000, maxBuffer: 64 * 1024 * 1024 },
  );
}

const week = '2026-03-02';
const retained = 'user_fixture_one';
const erased = 'user_fixture_two';
const waiting = 'user_fixture_pending_after_snapshot';
const createdAfterBackup = 'user_fixture_erased_after_snapshot';
const report = {
  daysPracticed: 1,
  charactersLearned: 1,
  charactersReviewed: 1,
  charactersSentBack: 0,
  milestonesReached: [],
  progress: { learned: 1, target: 5, next: null },
};

async function seedProgress(pool: Pool) {
  await seedFoundation(pool);
  for (const [learner, track, release, target] of [
    [fixture.learner, fixture.simplified, fixture.simplifiedRelease, 2],
    [fixture.otherLearner, fixture.traditional, fixture.traditionalRelease, 1],
  ] as const) {
    const lesson = v7();
    await pool.query(
      "update unwash.users set timezone = 'UTC', onboarding_status = 'completed' where id = $1",
      [learner],
    );
    await pool.query(
      `
      update unwash.learning_profiles set start_level_ordinal = 1, target_level_ordinal = $2,
        placement_algorithm_version = 'fixture-v1', placement_locked_at = '2026-03-02',
        learning_started_at = '2026-03-02' where user_id = $1
    `,
      [learner, target],
    );
    await pool.query(
      `
      insert into unwash.lesson_instances
        (id, user_id, local_date, timezone, track_id, release_id, assigned_at, completed_at, current_section, checkpoint_revision)
      values ($1, $2, $3, 'UTC', $4, $5, '2026-03-02T10:00Z', '2026-03-02T10:15Z', 'read', $6)
    `,
      [lesson, learner, week, track, release, v7()],
    );
    await pool.query(
      "insert into unwash.lesson_items (lesson_id, position, character_id) values ($1, 1, 'han-8eca')",
      [lesson],
    );
    await pool.query(
      `
      insert into unwash.learning_events (lesson_id, character_id, kind, occurred_at)
      values ($1, 'han-8eca', 'character_learned', '2026-03-02T10:15Z')
    `,
      [lesson],
    );
    await pool.query(
      `
      insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
      values ($1, $2, 'han-8eca', 'learned', 0)
    `,
      [learner, track],
    );
    await pool.query(
      'insert into unwash.weekly_reports (user_id, week_start, schema_version, report) values ($1, $2, 1, $3)',
      [learner, week, JSON.stringify(report)],
    );
  }
}

async function catalog(pool: Pool) {
  const ledger = (
    await pool.query('select * from unwash.migration_ledger order by id')
  ).rows;
  const relations = (
    await pool.query<{ name: string }>(`
    select quote_ident(c.relname) as name, pg_get_userbyid(c.relowner) as owner,
      c.relrowsecurity as rls,
      array(select a::text from unnest(coalesce(c.relacl, acldefault('r', c.relowner))) a order by a::text) as grants
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'unwash' and c.relkind = 'r' order by c.relname
  `)
  ).rows;
  const constraints = (
    await pool.query(`
    select c.conrelid::regclass::text as relation, c.conname, c.convalidated, c.contype,
      case when c.contype <> 'c' then pg_get_constraintdef(c.oid) end as definition
    from pg_constraint c join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'unwash' order by relation, c.conname
  `)
  ).rows;
  const policies = (
    await pool.query(
      "select * from pg_policies where schemaname = 'unwash' order by tablename, policyname",
    )
  ).rows;
  const routines = (
    await pool.query(`
    select p.proname, pg_get_userbyid(p.proowner) as owner, p.prosecdef, p.proconfig,
      array(select a::text from unnest(coalesce(p.proacl, acldefault('f', p.proowner))) a order by a::text) as grants
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'unwash' order by p.proname
  `)
  ).rows;
  const counts: Record<string, number> = {};
  for (const { name } of relations)
    counts[name] = (
      await pool.query<{ count: number }>(
        `select count(*)::int as count from unwash.${name}`,
      )
    ).rows[0]!.count;
  const columns = (
    await pool.query(`
    select a.attrelid::regclass::text as relation, a.attname, a.attnotnull,
      format_type(a.atttypid, a.atttypmod) as type,
      array(select acl::text from unnest(a.attacl) acl order by acl::text) as grants
    from pg_attribute a join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'unwash' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
    order by relation, a.attnum
  `)
  ).rows;
  return {
    ledger,
    relations,
    columns,
    constraints,
    policies,
    routines,
    counts,
  };
}

async function provisionRoles(pool: Pool) {
  await pool.query(`
    do $roles$
    begin
      if not exists (select from pg_roles where rolname = 'unwash_owner') then
        create role unwash_owner nologin noinherit;
      end if;
      if not exists (select from pg_roles where rolname = 'unwash_api') then
        create role unwash_api login noinherit;
      end if;
      if not exists (select from pg_roles where rolname = 'unwash_publisher') then
        create role unwash_publisher nologin noinherit;
      end if;
      if exists (
        select from pg_roles r where r.rolname in ('unwash_owner', 'unwash_api', 'unwash_publisher')
          and (r.rolsuper or r.rolinherit or r.rolcreaterole or r.rolcreatedb or r.rolreplication
            or r.rolbypassrls or r.rolcanlogin <> (r.rolname = 'unwash_api')
            or exists (select from pg_auth_members m where m.member = r.oid))
      ) then
        raise exception 'Unexpected Unwash restore role flags or membership';
      end if;
    end
    $roles$;
    grant unwash_owner to postgres with inherit false, set true;
  `);
}

const routineDefault = `
  select not exists (
    select from aclexplode(coalesce(
      (select defaclacl from pg_default_acl
        where defaclrole = 'unwash_owner'::regrole and defaclnamespace = 0 and defaclobjtype = 'f'),
      acldefault('f', 'unwash_owner'::regrole)
    )) where grantee = 0 and privilege_type = 'EXECUTE'
  ) as restricted
`;

async function replayDeletions(source: Pool, target: Pool) {
  const { rows } = await source.query<{
    id: string;
    clerk_user_id: string;
    deleted_at: string;
    erasure_complete: boolean;
  }>(`
    select id, clerk_user_id, deleted_at::text, erasure_complete from unwash.users
    where deleted_at is not null order by id
  `);
  const client = await target.connect();
  try {
    for (const marker of rows) {
      await client.query('begin');
      try {
        await client.query(
          `
          insert into unwash.users (id, clerk_user_id, created_at, updated_at, deleted_at)
          values ($1, $2, $3, $3, $3)
          on conflict (clerk_user_id) do update set deleted_at = excluded.deleted_at
          where not users.erasure_complete
        `,
          [marker.id, marker.clerk_user_id, marker.deleted_at],
        );
        if (marker.erasure_complete)
          await client.query('select unwash.purge_deleted_account($1)', [
            marker.clerk_user_id,
          ]);
        await client.query('commit');
      } catch (error) {
        await client.query('rollback');
        throw error;
      }
    }
  } finally {
    client.release();
  }
}

const source = await disposableDatabase(testDatabaseUrl);
let target: Awaited<ReturnType<typeof disposableDatabase>> | undefined;
let runtime: Pool | undefined;
let temporary: string | undefined;
try {
  target = await disposableDatabase(targetUrl);
  const migrations = await loadMigrations();
  await runMigrations(source.connection, migrations);
  await seedProgress(source.pool);
  const before = await catalog(source.pool);
  assert.equal(before.ledger.length, migrations.length);
  assert(before.constraints.every(({ convalidated }) => convalidated));

  for (const name of ['pg_dump', 'pg_restore'])
    assert.match(
      pgTool(name, ['--version']).toString(),
      /\(PostgreSQL\) 17\./u,
    );
  const dumpStarted = performance.now();
  const archive = pgTool('pg_dump', ['--format=custom', '--schema=unwash'], {
    url: source.url,
  });
  const dumpMs = Math.round(performance.now() - dumpStarted);
  let restoreInput = archive;
  let encryptedBytes: number | null = null;
  if (process.platform === 'win32') {
    temporary = await mkdtemp(join(tmpdir(), 'unwash-s22-archive-'));
    const encrypted = currentUserArchive('Protect', archive);
    const path = join(temporary, 'synthetic.dump.dpapi');
    await writeFile(path, encrypted, { flag: 'wx' });
    encryptedBytes = encrypted.length;
    restoreInput = currentUserArchive('Unprotect', await readFile(path));
    assert.deepEqual(restoreInput, archive);
  }
  const toc = pgTool('pg_restore', ['--list'], {
    input: restoreInput,
  }).toString();
  assert.match(toc, /TABLE DATA unwash migration_ledger/u);
  assert.match(toc, /TABLE DATA unwash weekly_reports/u);
  assert.doesNotMatch(toc, /TABLE DATA public/u);

  // Advance the authoritative state after the snapshot has been taken.
  const sourceDb = drizzle(source.pool);
  await purgeConfirmedAccount(sourceDb, erased);
  await purgeConfirmedAccount(sourceDb, createdAfterBackup);
  await tombstoneUser(sourceDb, waiting);

  await provisionRoles(target.pool);
  const restoreStarted = performance.now();
  pgTool('pg_restore', ['--exit-on-error', '--single-transaction'], {
    url: target.url,
    input: restoreInput,
  });
  const restoreMs = Math.round(performance.now() - restoreStarted);
  const restored = await catalog(target.pool);
  for (const section of Object.keys(before) as (keyof typeof before)[])
    assert.deepEqual(
      restored[section],
      before[section],
      `Restored ${section} differs from the snapshot`,
    );
  await assert.rejects(
    target.pool.query(
      'update unwash.learning_profiles set daily_bundle_size = 1 where user_id = $1',
      [fixture.learner],
    ),
    { code: '23514', constraint: 'learning_profiles_pace_check' },
  );

  const defaultWasRestored = (await target.pool.query(routineDefault)).rows[0]!
    .restricted;
  await target.pool.query(
    'alter default privileges for role unwash_owner revoke execute on functions from public',
  );
  assert.equal(
    (await source.pool.query(routineDefault)).rows[0]!.restricted,
    true,
  );
  assert.equal(
    (await target.pool.query(routineDefault)).rows[0]!.restricted,
    true,
  );
  const pendingMigrations = await runMigrations(target.connection, migrations);
  assert.equal(pendingMigrations, 0);

  const replayStarted = performance.now();
  await replayDeletions(source.pool, target.pool);
  const replayMs = Math.round(performance.now() - replayStarted);
  await replayDeletions(source.pool, target.pool);
  const selectMarkers = `
    select id, clerk_user_id, deleted_at, erasure_complete
    from unwash.users where deleted_at is not null order by clerk_user_id
  `;
  const markers = (await target.pool.query(selectMarkers)).rows;
  assert.deepEqual(markers, (await source.pool.query(selectMarkers)).rows);
  const complete = markers.filter(
    ({ erasure_complete }) => erasure_complete,
  ).length;
  const pending = markers.length - complete;
  assert.equal(complete, 2);
  assert.equal(pending, 2);
  const leftovers = await target.pool.query(`
    select from unwash.users u where erasure_complete and (
      exists (select from unwash.learning_profiles where user_id = u.id)
      or exists (select from unwash.lesson_instances where user_id = u.id)
      or exists (select from unwash.weekly_reports where user_id = u.id)
    )
  `);
  assert.equal(leftovers.rowCount, 0);

  runtime = new Pool({ ...target.connection, options: '-c role=unwash_api' });
  const db = drizzle(runtime);
  const app = createApp({
    database: () => db,
    databasePing: async () => {
      await runtime!.query('select 1');
    },
    verifyAuth: async (request) => {
      const subject = request.headers.get('authorization')?.slice(7);
      return subject ? { subject } : null;
    },
  });
  const request = (path: string, subject: string) =>
    app.request(
      path,
      {
        headers: { authorization: 'Bearer ' + subject },
      },
      {
        APP_ENV: 'local',
        CLERK_AUTHORIZED_PARTIES: 'http://127.0.0.1:5173',
        CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
        CLERK_SECRET_KEY: 'sk_test_fixture',
        DATABASE_URL: target!.url,
      },
    );
  const saved = await request(
    '/api/trpc/weekly.getReport?input=' +
      encodeURIComponent(JSON.stringify({ week })),
    retained,
  );
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), {
    result: {
      data: {
        schemaVersion: 1,
        weekStart: week,
        weekEnd: '2026-03-08',
        ...report,
      },
    },
  });
  const exported = await request('/api/account/export', retained);
  assert.equal(exported.status, 200);
  const data = (await exported.json()) as { characters: { state: string }[] };
  assert.equal(data.characters[0]?.state, 'learned');
  assert.equal(
    (await request('/api/trpc/diagnostic.database', retained)).status,
    200,
  );
  for (const subject of [
    erased,
    waiting,
    createdAfterBackup,
    'user_fixture_deleted',
  ]) {
    assert.equal(
      (await request('/api/trpc/onboarding.getState', subject)).status,
      401,
    );
    assert.equal((await request('/api/account/export', subject)).status, 401);
  }
  await assert.rejects(runtime.query('delete from unwash.weekly_reports'), {
    code: '42501',
  });

  console.log(
    JSON.stringify(
      {
        migrations: before.ledger.length,
        pendingMigrations,
        lastMigration: before.ledger.at(-1)?.filename,
        relations: before.relations.length,
        constraints: before.constraints.length,
        policies: before.policies.length,
        archiveBytes: archive.length,
        encryptedBytes,
        dumpMs,
        restoreMs,
        replayMs,
        defaultWasRestored,
        complete,
        pending,
        reportRecovered: true,
        learnedProgressRecovered: true,
        databaseDiagnostic: 'ok',
      },
      null,
      2,
    ),
  );
} finally {
  await runtime?.end();
  await Promise.all([target?.close(), source.close()]);
  if (temporary) {
    await rm(join(temporary, 'synthetic.dump.dpapi'), { force: true });
    await rmdir(temporary);
  }
}
