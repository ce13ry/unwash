import { describe, expect, it } from 'vitest';
import { databaseConfig } from '../src/database/client';

const remote =
  'postgresql://user:fixture_pw@fixture.pooler.supabase.com:6543/postgres';

describe('database connection settings', () => {
  it('verifies the server certificate for a remote database', () => {
    expect(databaseConfig(remote).ssl).toEqual({
      ca: expect.stringContaining('BEGIN CERTIFICATE'),
      rejectUnauthorized: true,
    });
  });

  // pg lets these URL options replace the certificate check.
  it.each([
    'sslmode=no-verify',
    'sslmode=disable',
    'ssl=false',
    'sslmode=verify-full&sslrootcert=C:/missing.crt',
  ])('ignores "%s" in the connection string', (option) => {
    const config = databaseConfig(`${remote}?${option}&application_name=x`);

    expect(config.connectionString).toBe(`${remote}?application_name=x`);
    expect(config.ssl).toMatchObject({ rejectUnauthorized: true });
  });

  it('allows an unencrypted connection only to this computer', () => {
    for (const host of ['127.0.0.1', 'localhost', '[::1]']) {
      const url = `postgresql://postgres:postgres@${host}:54329/unwash`;
      expect(databaseConfig(url).ssl).toBe(false);
    }
    const lookalike = 'postgresql://postgres:postgres@localhost.example/x';
    expect(databaseConfig(lookalike).ssl).not.toBe(false);
  });
});
