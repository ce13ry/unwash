export type AppEnvironment = 'local' | 'preview' | 'production';

export type WorkerBindings = {
  APP_ENV: string;
  CLERK_AUTHORIZED_PARTIES: string;
  CLERK_JWT_KEY?: string;
  CLERK_PUBLISHABLE_KEY: string;
  CLERK_SECRET_KEY?: string;
  HYPERDRIVE: { connectionString: string };
};

export type ServerEnvironment = {
  appEnvironment: AppEnvironment;
  authorizedParties: string[];
  clerkJwtKey?: string;
  clerkPublishableKey: string;
  clerkSecretKey?: string;
  databaseUrl: string;
};

const allowedEnvironments = new Set<AppEnvironment>([
  'local',
  'preview',
  'production',
]);

function requireValue(
  source: WorkerBindings,
  name: Exclude<keyof WorkerBindings, 'HYPERDRIVE'>,
): string {
  const value = source[name];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Missing required server binding: ${name}`);
  }
  return value;
}

export function validateServerEnvironment(
  source: WorkerBindings,
): ServerEnvironment {
  const appEnvironment = requireValue(source, 'APP_ENV');
  if (!allowedEnvironments.has(appEnvironment as AppEnvironment)) {
    throw new Error('Invalid server binding: APP_ENV');
  }

  const clerkPublishableKey = requireValue(source, 'CLERK_PUBLISHABLE_KEY');
  if (!clerkPublishableKey.startsWith('pk_')) {
    throw new Error('Invalid server binding: CLERK_PUBLISHABLE_KEY');
  }

  const clerkSecretKey = source.CLERK_SECRET_KEY?.trim() || undefined;
  const clerkJwtKey = source.CLERK_JWT_KEY?.trim() || undefined;
  if (!clerkSecretKey && !clerkJwtKey) {
    throw new Error(
      'Missing required server binding: CLERK_SECRET_KEY or CLERK_JWT_KEY',
    );
  }

  const authorizedParties = requireValue(source, 'CLERK_AUTHORIZED_PARTIES')
    .split(',')
    .map((party) => party.trim())
    .filter(Boolean);
  if (
    authorizedParties.length === 0 ||
    authorizedParties.some((party) => {
      try {
        return new URL(party).origin !== party;
      } catch {
        return true;
      }
    })
  ) {
    throw new Error('Invalid server binding: CLERK_AUTHORIZED_PARTIES');
  }

  const databaseUrl = source.HYPERDRIVE?.connectionString;
  if (!databaseUrl) {
    throw new Error('Missing required server binding: HYPERDRIVE');
  }
  try {
    const url = new URL(databaseUrl);
    if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
      throw new Error('wrong protocol');
    }
  } catch {
    throw new Error('Invalid server binding: HYPERDRIVE');
  }

  return {
    appEnvironment: appEnvironment as AppEnvironment,
    authorizedParties,
    clerkPublishableKey,
    ...(clerkSecretKey ? { clerkSecretKey } : {}),
    ...(clerkJwtKey ? { clerkJwtKey } : {}),
    databaseUrl,
  };
}
