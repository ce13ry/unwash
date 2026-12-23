import { createClerkClient } from '@clerk/backend';
import type { ServerEnvironment } from './environment';

export type VerifiedIdentity = Readonly<{ subject: string }>;

export type AuthVerifier = (
  request: Request,
  environment: ServerEnvironment,
) => Promise<VerifiedIdentity | null>;

export const verifyClerkRequest: AuthVerifier = async (
  request,
  environment,
) => {
  const clerk = createClerkClient({
    publishableKey: environment.clerkPublishableKey,
    ...(environment.clerkSecretKey
      ? { secretKey: environment.clerkSecretKey }
      : {}),
    ...(environment.clerkJwtKey ? { jwtKey: environment.clerkJwtKey } : {}),
  });
  const requestState = await clerk.authenticateRequest(request, {
    acceptsToken: 'session_token',
    authorizedParties: environment.authorizedParties,
  });
  const auth = requestState.toAuth();

  if (!auth?.isAuthenticated || !auth.userId) return null;
  return Object.freeze({ subject: auth.userId });
};
