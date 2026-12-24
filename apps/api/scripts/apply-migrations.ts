import { parseArgs } from 'node:util';
import {
  loadMigrations,
  migrationConnection,
  MigrationError,
  runMigrations,
} from './migration-runner';

try {
  const { values } = parseArgs({
    options: {
      baseline: { type: 'boolean' },
      'project-ref': { type: 'string' },
      'confirm-rollout': { type: 'boolean' },
    },
  });
  const { MIGRATION_DATABASE_URL: databaseUrl } = process.env;
  if (!databaseUrl) throw new MigrationError('Missing MIGRATION_DATABASE_URL.');
  const projectRef = values['project-ref'];
  const config = migrationConnection(databaseUrl, projectRef);
  if (projectRef && !values['confirm-rollout']) {
    throw new MigrationError(
      'Complete the shared-project preflight before passing --confirm-rollout.',
    );
  }
  const applied = await runMigrations(config, await loadMigrations(), {
    baseline: values.baseline ?? false,
    log: (message) => console.log(message),
  });
  console.log(`Applied ${applied} pending migration(s).`);
} catch (error) {
  console.error(
    error instanceof MigrationError
      ? error.message
      : 'Migration failed. Check the operator connection and database privileges.',
  );
  process.exitCode = 1;
}
