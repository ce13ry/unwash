// Applies every committed SQL file, in order, to a blank database.
// S02 replaces this with the real migration workflow.
import { readdir, readFile } from 'node:fs/promises';
import { Client } from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL');
}

const directory = new URL('../drizzle/', import.meta.url);
const files = (await readdir(directory))
  .filter((file) => file.endsWith('.sql'))
  .sort();

const client = new Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query('begin');
  for (const file of files) {
    await client.query(await readFile(new URL(file, directory), 'utf8'));
    console.log(`Applied ${file}`);
  }
  await client.query('commit');
} finally {
  // Closing without a commit rolls back a partly applied set.
  await client.end();
}
