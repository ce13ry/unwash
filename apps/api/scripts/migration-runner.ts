import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { Client, type ClientConfig } from 'pg';
import { supabaseRootCertificate } from '../src/database/supabase-ca';

const directory = new URL('../drizzle/', import.meta.url);
const legacyMigrationCount = 3;

export class MigrationError extends Error {}

export type Migration = {
  id: number;
  filename: string;
  checksum: string;
  sql: string;
};

export async function loadMigrations() {
  const filenames = (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort();
  return Promise.all(
    filenames.map(async (filename, id) => {
      if (
        !new RegExp(`^${String(id).padStart(4, '0')}_[a-z0-9_]+\\.sql$`).test(
          filename,
        )
      ) {
        throw new MigrationError(
          'Migration filenames must form a contiguous numbered history.',
        );
      }
      const sql = (
        await readFile(new URL(filename, directory), 'utf8')
      ).replaceAll('\r\n', '\n');
      return {
        id,
        filename,
        sql,
        checksum: createHash('sha256').update(sql).digest('hex'),
      };
    }),
  );
}

export function migrationConnection(
  value: string,
  projectRef?: string,
): ClientConfig {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new MigrationError('MIGRATION_DATABASE_URL is invalid.');
  }
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    url.search ||
    url.hash ||
    !url.pathname.slice(1)
  ) {
    throw new MigrationError(
      'Use a PostgreSQL URL with a database name and no URL options.',
    );
  }
  const local = ['127.0.0.1', '[::1]'].includes(url.hostname);
  if (local) {
    if (url.username !== 'postgres' || projectRef)
      throw new MigrationError('Invalid local migration target.');
    return {
      connectionString: url.toString(),
      ssl: false,
      connectionTimeoutMillis: 10_000,
    };
  }

  const direct = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(url.hostname);
  const sessionPool = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname);
  if (
    !projectRef ||
    url.port !== '5432' ||
    !(
      (direct?.[1] === projectRef && url.username === 'postgres') ||
      (sessionPool && url.username === `postgres.${projectRef}`)
    )
  ) {
    throw new MigrationError(
      'Remote migrations require the matching Supabase project ref and a direct or session pooler URL on port 5432.',
    );
  }
  return {
    connectionString: url.toString(),
    connectionTimeoutMillis: 10_000,
    ssl: { ca: supabaseRootCertificate, rejectUnauthorized: true },
  };
}

async function inTransaction(client: Client, work: () => Promise<void>) {
  await client.query('begin');
  try {
    await work();
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  }
}

async function checkLegacyBaseline(client: Client) {
  const {
    rows: [probe],
  } = await client.query<Record<string, unknown>>(`
    select
      c.relkind, c.relpersistence, c.relrowsecurity, c.relforcerowsecurity,
      pg_get_userbyid(c.relowner) = current_user as expected_owner,
      (select jsonb_agg(jsonb_build_array(a.attname, format_type(a.atttypid, a.atttypmod),
        a.attnotnull, pg_get_expr(d.adbin, d.adrelid)) order by a.attnum)
       from pg_attribute a left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
       where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) as columns,
      (select array_agg(pg_get_constraintdef(k.oid) order by k.conname)
       from pg_constraint k where k.conrelid = c.oid) as constraints,
      (select count(*)::int from pg_index i where i.indrelid = c.oid and i.indisvalid) as valid_indexes,
      not exists (select from pg_policy p where p.polrelid = c.oid) as no_policies,
      not exists (select from pg_trigger g where g.tgrelid = c.oid and not g.tgisinternal) as no_triggers,
      not exists (
        select from pg_roles r where r.rolname in ('anon', 'authenticated')
        and (has_table_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
          or has_any_column_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
      ) as public_roles_denied,
      not exists (
        select from pg_default_acl a cross join lateral aclexplode(a.defaclacl) p
        left join pg_roles r on r.oid = p.grantee
        where a.defaclrole = c.relowner and a.defaclobjtype = 'r'
        and a.defaclnamespace in (0, c.relnamespace)
        and (p.grantee = 0 or r.rolname in ('anon', 'authenticated'))
      ) as defaults_closed,
      (select count(*) from pg_roles where rolname in ('anon', 'authenticated')) in (0, 2) as roles_match
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 's01_transaction_probe'
  `);
  const expected = {
    relkind: 'r',
    relpersistence: 'p',
    relrowsecurity: true,
    relforcerowsecurity: false,
    expected_owner: true,
    columns: [
      ['probe_id', 'uuid', true, null],
      ['marker', 'text', true, null],
      ['created_at', 'timestamp with time zone', true, 'now()'],
    ],
    constraints: ['UNIQUE (marker)', 'PRIMARY KEY (probe_id)'],
    valid_indexes: 2,
    no_policies: true,
    no_triggers: true,
    public_roles_denied: true,
    defaults_closed: true,
    roles_match: true,
  };
  for (const [field, value] of Object.entries(expected)) {
    if (JSON.stringify(probe?.[field]) !== JSON.stringify(value)) {
      throw new MigrationError(
        `Legacy baseline differs in ${field}. Review the database before migrating.`,
      );
    }
  }
}

async function bootstrapLedger(client: Client) {
  await client.query(`
    do $bootstrap$
    begin
      if not exists (select from pg_roles where rolname = 'unwash_owner') then
        create role unwash_owner nologin noinherit;
      end if;
      if not exists (select from pg_roles where rolname = 'unwash_api') then
        create role unwash_api login noinherit;
      end if;
      if exists (
        select from pg_roles r where r.rolname in ('unwash_owner', 'unwash_api')
        and (r.rolsuper or r.rolinherit or r.rolcreaterole or r.rolcreatedb
          or r.rolreplication or r.rolbypassrls or r.rolcanlogin <> (r.rolname = 'unwash_api')
          or exists (select from pg_auth_members m where m.member = r.oid))
      ) then
        raise exception 'Unexpected Unwash role flags or membership' using errcode = '42501';
      end if;
    end
    $bootstrap$;
    grant unwash_owner to postgres with inherit false, set true;
    create schema unwash authorization unwash_owner;
    set local role unwash_owner;
    revoke all on schema unwash from public;
    do $schema_acl$
    declare
      public_role text;
    begin
      for public_role in select rolname from pg_roles
        where rolname in ('anon', 'authenticated', 'service_role', 'unwash_api')
      loop
        execute format('revoke all on schema unwash from %I', public_role);
      end loop;
    end
    $schema_acl$;
    create table unwash.migration_ledger (
      id integer primary key check (id >= 0),
      filename text not null unique,
      checksum text not null check (checksum ~ '^[a-f0-9]{64}$'),
      applied_at timestamptz not null default now(),
      baselined boolean not null default false
    );
    alter table unwash.migration_ledger enable row level security;
  `);
}

async function record(client: Client, migration: Migration, baseline: boolean) {
  await client.query('set local role unwash_owner');
  await client.query(
    'insert into unwash.migration_ledger (id, filename, checksum, baselined) values ($1, $2, $3, $4)',
    [migration.id, migration.filename, migration.checksum, baseline],
  );
}

export async function runMigrations(
  config: ClientConfig,
  migrations: readonly Migration[],
  {
    baseline = false,
    log,
  }: { baseline?: boolean; log?: (message: string) => void } = {},
) {
  if (
    migrations.length < legacyMigrationCount ||
    migrations.some(({ id }, index) => id !== index)
  ) {
    throw new MigrationError('Incomplete or unordered migration source.');
  }
  const client = new Client(config);
  await client.connect();
  try {
    // Session scope is required across both history validation and file commits.
    await client.query('select pg_advisory_lock(173136139, 2)');
    await client.query('set search_path = public');
    const {
      rows: [catalog],
    } = await client.query<{
      operator: boolean;
      ledger: boolean;
      app_schema: boolean;
      probe: boolean;
    }>(`
      select current_user = 'postgres' as operator,
        to_regclass('unwash.migration_ledger') is not null as ledger,
        to_regnamespace('unwash') is not null as app_schema,
        to_regclass('public.s01_transaction_probe') is not null as probe
    `);
    if (!catalog?.operator)
      throw new MigrationError(
        'The migration connection must use the postgres operator.',
      );
    if (baseline && catalog.ledger)
      throw new MigrationError(
        'The migration ledger already exists. Run without --baseline.',
      );
    if (!catalog.ledger) {
      if (catalog.app_schema)
        throw new MigrationError(
          'Unwash schema already exists without a ledger. Review the database.',
        );
      if (!baseline && catalog.probe)
        throw new MigrationError(
          'Legacy probe present. Verify its provenance and use --baseline.',
        );
      await inTransaction(client, async () => {
        if (baseline) await checkLegacyBaseline(client);
        await bootstrapLedger(client);
        if (baseline) {
          for (const migration of migrations.slice(0, legacyMigrationCount)) {
            await record(client, migration, true);
          }
        }
      });
      if (baseline) log?.('Baselined 0000–0002.');
    }

    let applied: Pick<Migration, 'id' | 'filename' | 'checksum'>[] = [];
    await inTransaction(client, async () => {
      await client.query('set local role unwash_owner');
      const result = await client.query<
        Pick<Migration, 'id' | 'filename' | 'checksum'>
      >(
        'select id, filename, checksum from unwash.migration_ledger order by id',
      );
      applied = result.rows;
    });
    for (const [index, entry] of applied.entries()) {
      const file = migrations[index];
      if (
        !file ||
        file.id !== entry.id ||
        file.filename !== entry.filename ||
        file.checksum !== entry.checksum
      ) {
        throw new MigrationError(
          'Migration history differs from the committed files. Review the ledger before retrying.',
        );
      }
    }

    for (const migration of migrations.slice(applied.length)) {
      await inTransaction(client, async () => {
        try {
          // This historical file omitted its role switch. Preserve its checksum
          // and apply its table changes as the existing owner.
          if (migration.filename === '0007_account_preferences.sql')
            await client.query('set local role unwash_owner');
          await client.query(migration.sql);
          await record(client, migration, false);
        } catch (error) {
          const code = (error as { code?: unknown }).code;
          const sqlState =
            typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)
              ? ` (${code})`
              : '';
          throw new MigrationError(
            `Migration ${migration.filename} rolled back${sqlState}.`,
          );
        }
      });
      log?.(`Applied ${migration.filename}`);
    }
    return migrations.length - applied.length;
  } finally {
    await client.end();
  }
}
