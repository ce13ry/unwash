export type HealthResult = {
  requestId: string | null;
  status: 'ok';
};

export async function getHealth(signal?: AbortSignal): Promise<HealthResult> {
  const response = await fetch('/api/health', {
    headers: { accept: 'application/json' },
    ...(signal ? { signal } : {}),
  });

  if (!response.ok) {
    throw new Error('The platform health check did not succeed.');
  }

  const body = (await response.json()) as unknown;
  if (
    typeof body !== 'object' ||
    body === null ||
    !('status' in body) ||
    body.status !== 'ok'
  ) {
    throw new Error('The platform health response was invalid.');
  }

  return {
    status: 'ok',
    requestId: response.headers.get('x-request-id'),
  };
}
