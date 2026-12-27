import { parseArgs } from 'node:util';
import { Pool } from 'pg';
import { migrationConnection, MigrationError } from './migration-runner';
import { runRetention } from './retention';

try {
  const { values } = parseArgs({
    options: {
      apply: { type: 'boolean' },
      'project-ref': { type: 'string' },
      'confirm-rollout': { type: 'boolean' },
    },
  });
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new MigrationError('Missing MIGRATION_DATABASE_URL.');
  const project = values['project-ref'];
  const connection = migrationConnection(url, project);
  if (project && values.apply && !values['confirm-rollout'])
    throw new MigrationError(
      'Complete the shared-project preflight before passing --confirm-rollout.',
    );
  const pool = new Pool({ ...connection, max: 1, statement_timeout: 15_000 });
  try {
    console.log(
      JSON.stringify(
        {
          mode: values.apply ? 'apply' : 'preview',
          tables: await runRetention(pool, values.apply),
        },
        null,
        2,
      ),
    );
  } finally {
    await pool.end();
  }
} catch (error) {
  console.error(
    error instanceof MigrationError
      ? error.message
      : 'Retention pass failed. Earlier batches may have committed. Preview before retrying.',
  );
  process.exitCode = 1;
}
