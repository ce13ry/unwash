import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createDatabasePing, getDatabase } from '../src/database/client';
import * as schema from '../src/database/schema';
import {
  disposableConnection,
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

const migrations = await loadMigrations();

it('rejects remote or URL-option overrides for integration test targets', () => {
  expect(() =>
    disposableConnection('postgresql://postgres@fixture.invalid/unwash'),
  ).toThrow(/loopback/);
  expect(() =>
    disposableConnection(
      'postgresql://postgres@127.0.0.1/unwash?host=fixture.invalid',
    ),
  ).toThrow(/URL options/);
});

// Cluster roles are shared across databases, so database integration files run in series.
describe.runIf(Boolean(testDatabaseUrl))(
  'S02 migration history and constraints',
  () => {
    it('serializes blank runs and matches the Drizzle table inventory', async () => {
      const db = await disposableDatabase();
      try {
        const counts = await Promise.all([
          runMigrations(db.connection, migrations),
          runMigrations(db.connection, migrations),
        ]);
        expect(counts.sort()).toEqual([0, migrations.length]);
        const { rows: tables } = await db.pool.query(`
        select relname, relrowsecurity, pg_get_userbyid(relowner) as owner
        from pg_class join pg_namespace on pg_namespace.oid = relnamespace
        where nspname = 'unwash' and relkind = 'r' order by relname
      `);
        expect(tables).toEqual(
          [
            ...Object.values(schema).map((table) => getTableConfig(table).name),
            'migration_ledger',
          ]
            .sort()
            .map((relname) => ({
              relname,
              relrowsecurity: true,
              owner: 'unwash_owner',
            })),
        );
        for (const table of Object.values(schema)) {
          const config = getTableConfig(table);
          const { rows: columns } = await db.pool.query(
            `
          select attname, format_type(atttypid, atttypmod) as type, attnotnull,
            pg_get_expr(adbin, adrelid) as default_sql
          from pg_attribute
          left join pg_attrdef on adrelid = attrelid and adnum = attnum
          where attrelid = $1::regclass and attnum > 0 and not attisdropped order by attnum
        `,
            ['unwash.' + config.name],
          );
          expect(columns).toEqual(
            config.columns.map((column) => ({
              attname: column.name,
              type: column.getSQLType(),
              attnotnull: column.notNull,
              default_sql:
                typeof column.default === 'boolean'
                  ? String(column.default)
                  : column.default
                    ? column.name === 'onboarding_status'
                      ? "'not_started'::text"
                      : 'now()'
                    : null,
            })),
          );
          const { rows: constraints } = await db.pool.query<{
            conname: string;
          }>(
            'select conname from pg_constraint where conrelid = $1::regclass order by conname',
            ['unwash.' + config.name],
          );
          expect(constraints.map((row) => row.conname)).toEqual(
            [
              ...config.checks.map((check) => check.name),
              ...config.foreignKeys.map((key) => key.getName()),
              ...config.uniqueConstraints.map((key) => key.name),
              config.name + '_pkey',
              // Drizzle does not model deferred constraint triggers.
              ...(table === schema.operationIdempotency
                ? ['operation_result_required']
                : []),
            ].sort(),
          );
          const { rows: indexes } = await db.pool.query<{ name: string }>(
            `
          select indexrelid::regclass::text as name from pg_index
          where indrelid = $1::regclass and not indisunique order by name
        `,
            ['unwash.' + config.name],
          );
          expect(indexes.map(({ name }) => name)).toEqual(
            config.indexes.map((entry) => 'unwash.' + entry.config.name).sort(),
          );
        }
        await expect(
          db.pool.query(
            "select to_regclass('public.s01_transaction_probe') as probe",
          ),
        ).resolves.toMatchObject({ rows: [{ probe: null }] });
        await expect(
          db.pool.query('select * from unwash.tracks'),
        ).resolves.toMatchObject({ rowCount: 0 });
        try {
          await createDatabasePing(db.url)();
        } finally {
          await getDatabase(db.url).$client.end();
        }
      } finally {
        await db.close();
      }
    });

    it('checks legacy history, rolls back failed SQL, and resumes', async () => {
      const db = await disposableDatabase();
      try {
        for (const file of migrations.slice(0, 3))
          await db.pool.query(file.sql);
        await expect(runMigrations(db.connection, migrations)).rejects.toThrow(
          /--baseline/,
        );
        await db.pool.query(
          'alter table public.s01_transaction_probe add column drift text',
        );
        await expect(
          runMigrations(db.connection, migrations, { baseline: true }),
        ).rejects.toThrow(/columns/);
        await db.pool.query(
          'alter table public.s01_transaction_probe drop column drift',
        );
        const faulty = migrations.map((file) =>
          file.id === 4
            ? {
                ...file,
                sql: file.sql + '\nselect missing_migration_function();',
              }
            : file,
        );
        await expect(
          runMigrations(db.connection, faulty, { baseline: true }),
        ).rejects.toThrow(/0004.*rolled back/);
        await expect(
          db.pool.query(
            'select id, baselined from unwash.migration_ledger order by id',
          ),
        ).resolves.toMatchObject({
          rows: [
            { id: 0, baselined: true },
            { id: 1, baselined: true },
            { id: 2, baselined: true },
            { id: 3, baselined: false },
          ],
        });
        await expect(
          db.pool.query("select to_regclass('unwash.users') as users"),
        ).resolves.toMatchObject({ rows: [{ users: null }] });
        await expect(runMigrations(db.connection, migrations)).resolves.toBe(
          migrations.length - 4,
        );
        await expect(runMigrations(db.connection, migrations)).resolves.toBe(0);
        await db.pool.query(
          "update unwash.migration_ledger set checksum = repeat('a', 64) where id = 0",
        );
        await expect(runMigrations(db.connection, migrations)).rejects.toThrow(
          /history differs/,
        );
      } finally {
        await db.close();
      }
    });

    it('resumes after 0006 with account DDL running as the app owner', async () => {
      const db = await disposableDatabase();
      try {
        await runMigrations(db.connection, migrations.slice(0, 7));
        // Disposable postgres is a superuser. Require the owner explicitly to
        // catch mistakes that Supabase's non-superuser postgres would reject.
        await db.pool.query(`
          create function public.require_user_table_owner() returns event_trigger
          language plpgsql as $$
          begin
            if current_user <> 'unwash_owner' and exists (
              select from pg_event_trigger_ddl_commands()
              where objid = 'unwash.users'::regclass
            ) then
              raise exception 'Account DDL requires the app owner' using errcode = '42501';
            end if;
          end;
          $$;
          create event trigger require_user_table_owner on ddl_command_end
          when tag in ('ALTER TABLE') execute function public.require_user_table_owner();
        `);
        await expect(runMigrations(db.connection, migrations)).resolves.toBe(
          migrations.length - 7,
        );
        await expect(runMigrations(db.connection, migrations)).resolves.toBe(0);
      } finally {
        await db.close();
      }
    });

    it('enforces profile states, track references, and immutable releases', async () => {
      const db = await disposableDatabase();
      try {
        await runMigrations(db.connection, migrations);
        await seedFoundation(db.pool);
        const f = fixture;
        for (const clerkId of ['user_fixture_one', 'user_fixture_deleted']) {
          await expect(
            db.pool.query(
              'insert into unwash.users values (gen_random_uuid(), $1)',
              [clerkId],
            ),
          ).rejects.toMatchObject({ code: '23505' });
        }
        await expect(
          db.pool.query(
            "update unwash.users set onboarding_status = 'unknown'",
          ),
        ).rejects.toMatchObject({ code: '23514' });
        for (const invalid of [
          "pronunciation_system = 'other'",
          'daily_bundle_size = 11',
          "start_level_ordinal = 2, target_level_ordinal = 1, placement_algorithm_version = 'fixture'",
          'placement_locked_at = now()',
          'learning_started_at = now()',
        ]) {
          await expect(
            db.pool.query(
              `update unwash.learning_profiles set ${invalid} where user_id = $1`,
              [f.learner],
            ),
          ).rejects.toMatchObject({ code: '23514' });
        }
        await expect(
          db.pool.query(
            `
        update unwash.learning_profiles set start_level_ordinal = 2, placement_algorithm_version = 'fixture'
        where user_id = $1`,
            [f.otherLearner],
          ),
        ).rejects.toMatchObject({ code: '23503' });
        const profile = await db.pool.query(
          `
        update unwash.learning_profiles set pronunciation_system = 'zhuyin',
          start_level_ordinal = 1, target_level_ordinal = 2, placement_algorithm_version = 'fixture',
          placement_locked_at = now(), learning_started_at = now()
        where user_id = $1 returning track_id`,
          [f.learner],
        );
        expect(profile.rows).toEqual([{ track_id: f.simplified }]);
        await expect(
          db.pool.query(
            'delete from unwash.levels where track_id = $1 and ordinal = 1',
            [f.simplified],
          ),
        ).rejects.toMatchObject({ code: '23503' });
        await expect(
          db.pool.query(
            "update unwash.curriculum_releases set version = 'changed'",
          ),
        ).rejects.toMatchObject({ code: '23514' });
        await expect(
          db.pool.query('delete from unwash.curriculum_releases'),
        ).rejects.toMatchObject({ code: '23514' });
        await expect(
          db.pool.query('delete from unwash.tracks where id = $1', [
            f.simplified,
          ]),
        ).rejects.toMatchObject({ code: '23503' });
        await db.pool.query('delete from unwash.users where id = $1', [
          f.learner,
        ]);
        await expect(
          db.pool.query(
            'select * from unwash.learning_profiles where user_id = $1',
            [f.learner],
          ),
        ).resolves.toMatchObject({ rowCount: 0 });
      } finally {
        await db.close();
      }
    });

    it('closes Supabase defaults and limits the API to its explicit grants', async () => {
      const db = await disposableDatabase();
      const created: string[] = [];
      try {
        for (const role of ['anon', 'authenticated', 'service_role']) {
          const { rowCount } = await db.pool.query(
            'select 1 from pg_roles where rolname = $1',
            [role],
          );
          if (rowCount === 0) {
            await db.pool.query(`create role ${role} nologin`);
            created.push(role);
          }
        }
        await db.pool.query(`
        alter default privileges in schema public grant select on tables to anon, authenticated;
        alter default privileges in schema public grant usage on sequences to anon, authenticated;
        alter default privileges in schema public grant execute on routines to anon, authenticated;
      `);
        for (const file of migrations.slice(0, 3))
          await db.pool.query(file.sql);
        await runMigrations(db.connection, migrations.slice(0, 3), {
          baseline: true,
        });
        await db.pool.query(`
        alter default privileges for role unwash_owner grant execute on routines to anon;
        alter default privileges for role unwash_owner in schema unwash grant usage on sequences to authenticated;
        alter default privileges for role unwash_owner grant select on tables to public;
      `);
        await runMigrations(db.connection, migrations);
        await seedFoundation(db.pool);
        await db.pool.query(`
        set role unwash_owner;
        create table unwash.privilege_canary (only_value integer);
        create sequence unwash.privilege_canary_sequence;
        create function unwash.privilege_canary_function() returns integer language sql as 'select 1';
        reset role;
      `);
        const { rows } = await db.pool.query(`
        select rolname,
          has_schema_privilege(oid, 'unwash', 'USAGE, CREATE') as schema_access,
          has_table_privilege(oid, 'unwash.privilege_canary', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN') as table_access,
          has_sequence_privilege(oid, 'unwash.privilege_canary_sequence', 'USAGE, SELECT, UPDATE') as sequence_access,
          has_function_privilege(oid, 'unwash.privilege_canary_function()', 'EXECUTE') as routine_access
        from pg_roles where rolname in ('anon', 'authenticated', 'service_role') order by rolname
      `);
        expect(rows).toEqual(
          ['anon', 'authenticated', 'service_role'].map((rolname) => ({
            rolname,
            schema_access: false,
            table_access: false,
            sequence_access: false,
            routine_access: false,
          })),
        );
        const {
          rows: [legacy],
        } = await db.pool.query(`
        select not exists (
          select from pg_default_acl d cross join lateral aclexplode(d.defaclacl) a
          join pg_roles r on r.oid = a.grantee
          where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 'public'::regnamespace
          and d.defaclobjtype in ('S', 'f') and r.rolname in ('anon', 'authenticated', 'service_role')
        ) as restricted
      `);
        expect(legacy).toEqual({ restricted: true });
        const runtime = await db.pool.connect();
        try {
          await runtime.query('set session authorization unwash_api');
          await expect(runtime.query('select 1 as ok')).resolves.toMatchObject({
            rows: [{ ok: 1 }],
          });
          await expect(
            runtime.query('select * from unwash.curriculum_releases'),
          ).resolves.toMatchObject({ rowCount: 2 });
          await expect(
            runtime.query(
              "select row_security_active('unwash.tracks') as active",
            ),
          ).resolves.toMatchObject({ rows: [{ active: true }] });
          for (const forbidden of [
            "update unwash.users set clerk_user_id = 'user_changed'",
            'delete from unwash.users',
            'update unwash.learning_profiles set user_id = gen_random_uuid()',
            'select * from unwash.migration_ledger',
            'truncate unwash.tracks',
            'create table unwash.denied (id int)',
            'set role unwash_owner',
          ]) {
            await expect(runtime.query(forbidden)).rejects.toMatchObject({
              code: '42501',
            });
          }
        } finally {
          await runtime.query('reset session authorization');
          runtime.release();
        }
      } finally {
        // Default ACLs are database-local. Remove role fixtures only after dropping this database.
        await db.close(async (admin) => {
          for (const role of created) await admin.query(`drop role ${role}`);
        });
      }
    });
  },
);
