import { afterEach, describe, expect, it, vi } from 'vitest';
import { runPreviewDiagnostics } from './diagnostics';

afterEach(() => vi.restoreAllMocks());

describe('preview authentication diagnostics', () => {
  it('uses a fresh bearer token for each protected procedure without returning it', async () => {
    const getToken = vi
      .fn<() => Promise<string | null>>()
      .mockResolvedValueOnce('session-token-one')
      .mockResolvedValueOnce('session-token-two');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ result: { data: { subject: 'user_alpha' } } }),
          { headers: { 'x-request-id': crypto.randomUUID() } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ result: { data: { status: 'ok' } } }), {
          headers: { 'x-request-id': crypto.randomUUID() },
        }),
      );

    const result = await runPreviewDiagnostics(getToken);

    expect(getToken).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/trpc/auth.me',
      expect.objectContaining({
        headers: expect.objectContaining({
          authorization: 'Bearer session-token-one',
          'x-user-id': 'untrusted-s01-identity-noise',
        }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/trpc/diagnostic.database',
      expect.objectContaining({
        headers: expect.objectContaining({
          authorization: 'Bearer session-token-two',
        }),
      }),
    );
    expect(JSON.stringify(result)).not.toContain('session-token');
    expect(JSON.stringify(result)).not.toContain('user_alpha');
  });

  it('stops before a request when Clerk has no session token', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    await expect(runPreviewDiagnostics(async () => null)).rejects.toThrow(
      'A Clerk session token was not available.',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
