export type SessionTokenProvider = () => Promise<string | null>;

export type DiagnosticObservation = {
  requestId: string | null;
  wallMilliseconds: number;
};

export type PreviewDiagnosticResult = {
  database: DiagnosticObservation;
  identity: DiagnosticObservation;
};

type TrpcSuccess = {
  result?: { data?: unknown };
};

async function callProtectedProcedure(
  path: 'auth.me' | 'diagnostic.database',
  getToken: SessionTokenProvider,
) {
  const token = await getToken();
  if (!token) throw new Error('A Clerk session token was not available.');

  const startedAt = performance.now();
  const response = await fetch(`/api/trpc/${path}`, {
    cache: 'no-store',
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${token}`,
      'x-user-id': 'untrusted-s01-identity-noise',
    },
  });
  const wallMilliseconds = performance.now() - startedAt;
  const body = (await response.json()) as TrpcSuccess;

  if (!response.ok) {
    throw new Error(`The ${path} diagnostic did not succeed.`);
  }

  return {
    body,
    observation: {
      requestId: response.headers.get('x-request-id'),
      wallMilliseconds,
    },
  };
}

export async function runPreviewDiagnostics(
  getToken: SessionTokenProvider,
): Promise<PreviewDiagnosticResult> {
  const identity = await callProtectedProcedure('auth.me', getToken);
  const identityData = identity.body.result?.data;
  if (
    typeof identityData !== 'object' ||
    identityData === null ||
    !('subject' in identityData) ||
    typeof identityData.subject !== 'string'
  ) {
    throw new Error('The identity diagnostic response was invalid.');
  }

  const database = await callProtectedProcedure(
    'diagnostic.database',
    getToken,
  );
  const databaseData = database.body.result?.data;
  if (
    typeof databaseData !== 'object' ||
    databaseData === null ||
    !('status' in databaseData) ||
    databaseData.status !== 'ok'
  ) {
    throw new Error('The database diagnostic response was invalid.');
  }

  return {
    database: database.observation,
    identity: identity.observation,
  };
}
