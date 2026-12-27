import { createClerkClient } from '@clerk/backend';
import { isClerkAPIResponseError } from '@clerk/backend/errors';
import type { ServerEnvironment } from './environment';

export type VerifiedIdentity = Readonly<{ subject: string }>;

export type AuthVerifier = (
  request: Request,
  environment: ServerEnvironment,
) => Promise<VerifiedIdentity | null>;

export async function deleteClerkIdentity(
  subject: string,
  environment: ServerEnvironment,
) {
  const clerk = createClerkClient({
    secretKey: environment.clerkSecretKey,
    telemetry: { disabled: true },
  });
  try {
    const result = await clerk.users.deleteUser(subject);
    // The API returns a deleted-object resource even though this SDK signature
    // currently declares a User.
    if (
      result?.id !== subject ||
      !('deleted' in result) ||
      result.deleted !== true
    )
      throw new Error('Clerk did not confirm account deletion.');
  } catch (error) {
    // A previous attempt may have deleted the identity before responding.
    if (
      !isClerkAPIResponseError(error) ||
      error.status !== 404 ||
      !error.errors.some(({ code }) => code === 'resource_not_found')
    )
      throw error;
  }
}

export const verifyClerkRequest: AuthVerifier = async (
  request,
  environment,
) => {
  if (!/^Bearer [\w.-]+$/iu.test(request.headers.get('authorization') ?? ''))
    return null;

  const clerk = createClerkClient({
    publishableKey: environment.clerkPublishableKey,
    secretKey: environment.clerkSecretKey,
    telemetry: { disabled: true },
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
