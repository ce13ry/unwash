import { attachDatabasePool } from '@vercel/functions';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import { supabaseRootCertificate } from './supabase-ca';

export type S01Database = NodePgDatabase;

export const maxConnections = 5;

const localHosts = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function databaseConfig(databaseUrl: string): PoolConfig {
  const url = new URL(databaseUrl);
  // pg lets SSL options in the URL override the certificate check below.
  for (const name of [...url.searchParams.keys()]) {
    if (name.startsWith('ssl')) url.searchParams.delete(name);
  }

  return {
    connectionString: url.toString(),
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 5_000,
    max: maxConnections,
    ssl: localHosts.has(url.hostname)
      ? false
      : { ca: supabaseRootCertificate, rejectUnauthorized: true },
  };
}

function openDatabase(databaseUrl: string) {
  const pool = new Pool(databaseConfig(databaseUrl));
  // The pool replaces a dropped idle connection. Without a listener, the same
  // event would crash the process.
  pool.on('error', () => undefined);
  // Lets Vercel close idle connections before it suspends the function.
  attachDatabasePool(pool);
  return drizzle({ client: pool });
}

const databases = new Map<string, ReturnType<typeof openDatabase>>();

// Requests served by the same function instance share one small pool.
export function getDatabase(databaseUrl: string) {
  let database = databases.get(databaseUrl);
  if (!database) {
    database = openDatabase(databaseUrl);
    databases.set(databaseUrl, database);
  }
  return database;
}

export function createDatabasePing(databaseUrl: string) {
  return async () => {
    const result = await getDatabase(databaseUrl).execute(sql`select 1 as ok`);
    if (result.rows.length !== 1)
      throw new Error('Database health result was invalid.');
  };
}
