import { describe, expect, it } from 'vitest';
import {
  validateServerEnvironment,
  type ServerBindings,
} from '../src/environment';

const validBindings: ServerBindings = {
  APP_ENV: 'preview',
  CLERK_AUTHORIZED_PARTIES: 'https://preview.example.com',
  CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
  CLERK_SECRET_KEY: 'sk_test_fixture',
  DATABASE_URL: 'postgresql://fixture.invalid/unwash',
};

describe('server environment validation', () => {
  it('parses a complete environment without returning unknown bindings', () => {
    expect(validateServerEnvironment(validBindings)).toEqual({
      appEnvironment: 'preview',
      authorizedParties: ['https://preview.example.com'],
      clerkPublishableKey: 'pk_test_fixture',
      clerkSecretKey: 'sk_test_fixture',
      databaseUrl: 'postgresql://fixture.invalid/unwash',
    });
  });

  it.each([
    'APP_ENV',
    'CLERK_AUTHORIZED_PARTIES',
    'CLERK_PUBLISHABLE_KEY',
    'CLERK_SECRET_KEY',
    'DATABASE_URL',
  ] as const)('fails closed when %s is missing', (name) => {
    const incomplete = { ...validBindings, [name]: '' };
    expect(() => validateServerEnvironment(incomplete)).toThrow(name);
  });

  it('rejects a malformed DATABASE_URL without printing it', () => {
    const malformed = {
      ...validBindings,
      DATABASE_URL: 'https://user:secret@fixture.invalid',
    };
    expect(() => validateServerEnvironment(malformed)).toThrow(
      /^Invalid server binding: DATABASE_URL$/,
    );
  });

  it('requires HTTPS for hosted Clerk authorized parties', () => {
    const httpParty = {
      ...validBindings,
      CLERK_AUTHORIZED_PARTIES: 'http://preview.example.com',
    };
    expect(() => validateServerEnvironment(httpParty)).toThrow(
      'CLERK_AUTHORIZED_PARTIES',
    );
    expect(
      validateServerEnvironment({
        ...httpParty,
        APP_ENV: 'local',
        CLERK_AUTHORIZED_PARTIES: 'http://127.0.0.1:5173',
      }).authorizedParties,
    ).toEqual(['http://127.0.0.1:5173']);
  });

  // Clerk rejects every request without a secret key, even with a JWT key.
  it('does not accept a JWT key in place of the secret key', () => {
    const incomplete = {
      ...validBindings,
      CLERK_JWT_KEY: 'fixture',
      CLERK_SECRET_KEY: '',
    };
    expect(() => validateServerEnvironment(incomplete)).toThrow(
      'CLERK_SECRET_KEY',
    );
  });
});
