import { afterEach, describe, expect, it, vi } from 'vitest';
import handler from '../src/index';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('deployed request handler', () => {
  it('reads its settings from the process environment', async () => {
    vi.stubEnv('APP_ENV', 'preview');
    vi.stubEnv('CLERK_AUTHORIZED_PARTIES', 'https://preview.example.com');
    vi.stubEnv('CLERK_PUBLISHABLE_KEY', 'pk_test_fixture');
    vi.stubEnv('CLERK_SECRET_KEY', 'sk_test_fixture');
    vi.stubEnv('DATABASE_URL', 'postgresql://fixture.invalid/unwash');

    const response = await handler.fetch(
      new Request('https://preview.example.com/api/health'),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('returns a bounded error when a setting is missing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubEnv('DATABASE_URL', '');

    const response = await handler.fetch(
      new Request('https://preview.example.com/api/health'),
    );
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(JSON.parse(text).error.requestId).toBe(
      response.headers.get('x-request-id'),
    );
    expect(text).not.toMatch(/DATABASE_URL|CLERK|binding/);
    expect(log).toHaveBeenCalledOnce();
  });
});
