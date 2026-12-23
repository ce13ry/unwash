import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { sql } from 'drizzle-orm';

export function createDatabase(databaseUrl: string) {
  const client = neon(databaseUrl);
  return drizzle({ client });
}

export function createDatabasePing(databaseUrl: string) {
  const database = createDatabase(databaseUrl);

  return async () => {
    const result = await database.execute(sql`select 1 as ok`);
    if (result.rows.length !== 1)
      throw new Error('Database health result was invalid.');
  };
}

export type S01Database = ReturnType<typeof createDatabase>;
