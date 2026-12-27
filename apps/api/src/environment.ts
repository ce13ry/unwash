export type AppEnvironment = 'local' | 'preview' | 'production';

export type ServerBindings = {
  APP_ENV: string;
  CLERK_AUTHORIZED_PARTIES: string;
  CLERK_JWT_KEY?: string;
  CLERK_PUBLISHABLE_KEY: string;
  CLERK_SECRET_KEY: string;
  CLERK_WEBHOOK_SIGNING_SECRET?: string;
  DATABASE_URL: string;
  OBSERVABILITY_RELEASE?: string;
  OBSERVABILITY_PROBE_TOKEN?: string;
  OBSERVABILITY_CLIENT_ERRORS?: string;
  SENTRY_DSN?: string;
  POSTHOG_PROJECT_TOKEN?: string;
  POSTHOG_REGION?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  CRON_SECRET?: string;
};

export type ServerEnvironment = {
  appEnvironment: AppEnvironment;
  authorizedParties: string[];
  clerkJwtKey?: string;
  clerkPublishableKey: string;
  clerkSecretKey: string;
  databaseUrl: string;
};

const allowedEnvironments = new Set<AppEnvironment>([
  'local',
  'preview',
  'production',
]);

function requireValue(
  source: ServerBindings,
  name: keyof ServerBindings,
): string {
  const value = source[name];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Missing required server binding: ${name}`);
  }
  return value;
}

export function validateServerEnvironment(
  source: ServerBindings,
): ServerEnvironment {
  const appEnvironment = requireValue(source, 'APP_ENV');
  if (!allowedEnvironments.has(appEnvironment as AppEnvironment)) {
    throw new Error('Invalid server binding: APP_ENV');
  }

  const clerkPublishableKey = requireValue(source, 'CLERK_PUBLISHABLE_KEY');
  if (!clerkPublishableKey.startsWith('pk_')) {
    throw new Error('Invalid server binding: CLERK_PUBLISHABLE_KEY');
  }

  const clerkSecretKey = requireValue(source, 'CLERK_SECRET_KEY').trim();
  const clerkJwtKey = source.CLERK_JWT_KEY?.trim() || undefined;

  const authorizedParties = requireValue(source, 'CLERK_AUTHORIZED_PARTIES')
    .split(',')
    .map((party) => party.trim())
    .filter(Boolean);
  if (
    authorizedParties.length === 0 ||
    authorizedParties.some((party) => {
      try {
        const { origin, protocol } = new URL(party);
        return (
          origin !== party ||
          (protocol !== 'https:' &&
            !(appEnvironment === 'local' && protocol === 'http:'))
        );
      } catch {
        return true;
      }
    })
  ) {
    throw new Error('Invalid server binding: CLERK_AUTHORIZED_PARTIES');
  }

  const databaseUrl = requireValue(source, 'DATABASE_URL').trim();
  try {
    const url = new URL(databaseUrl);
    if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
      throw new Error('wrong protocol');
    }
  } catch {
    throw new Error('Invalid server binding: DATABASE_URL');
  }

  return {
    appEnvironment: appEnvironment as AppEnvironment,
    authorizedParties,
    clerkPublishableKey,
    clerkSecretKey,
    ...(clerkJwtKey ? { clerkJwtKey } : {}),
    databaseUrl,
  };
}
