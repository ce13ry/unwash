export type PublicEnvironment = {
  appEnvironment: 'local' | 'preview' | 'production';
  clerkPublishableKey: string;
};

const allowedEnvironments = new Set(['local', 'preview', 'production']);

export function validatePublicEnvironment(
  source: Record<string, string | boolean | undefined>,
): PublicEnvironment {
  const appEnvironment = source.VITE_APP_ENV;
  if (
    typeof appEnvironment !== 'string' ||
    !allowedEnvironments.has(appEnvironment)
  ) {
    throw new Error(
      'Invalid or missing public environment variable: VITE_APP_ENV',
    );
  }

  const clerkPublishableKey = source.VITE_CLERK_PUBLISHABLE_KEY;
  if (
    typeof clerkPublishableKey !== 'string' ||
    !clerkPublishableKey.startsWith('pk_')
  ) {
    throw new Error(
      'Invalid or missing public environment variable: VITE_CLERK_PUBLISHABLE_KEY',
    );
  }

  return {
    appEnvironment: appEnvironment as PublicEnvironment['appEnvironment'],
    clerkPublishableKey,
  };
}
