import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';

export type S01Database = NodePgDatabase;

// Opens one connection for the callback and always closes it. Hyperdrive does
// the pooling, so the Worker must not keep a client between requests.
export async function withDatabase<T>(
  databaseUrl: string,
  run: (database: S01Database) => Promise<T>,
): Promise<T> {
  const client = new Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 10_000,
  });
  // A dropped connection already rejects the pending query. Without a listener,
  // the same event would also crash the process.
  client.on('error', () => undefined);

  try {
    await client.connect();
    return await run(drizzle({ client }));
  } finally {
    await client.end().catch(() => undefined);
  }
}

export function createDatabasePing(databaseUrl: string) {
  return () =>
    withDatabase(databaseUrl, async (database) => {
      const result = await database.execute(sql`select 1 as ok`);
      if (result.rows.length !== 1)
        throw new Error('Database health result was invalid.');
    });
}
