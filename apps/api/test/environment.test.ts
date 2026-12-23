import { describe, expect, it } from 'vitest';
import {
  validateServerEnvironment,
  type WorkerBindings,
} from '../src/environment';

const validBindings: WorkerBindings = {
  APP_ENV: 'preview',
  CLERK_AUTHORIZED_PARTIES: 'https://preview.example.com',
  CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
  CLERK_SECRET_KEY: 'sk_test_fixture',
  HYPERDRIVE: { connectionString: 'postgresql://fixture.invalid/unwash' },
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
  ] as const)('fails closed when %s is missing', (name) => {
    const incomplete = { ...validBindings, [name]: '' };
    expect(() => validateServerEnvironment(incomplete)).toThrow(name);
  });

  it('fails closed when the HYPERDRIVE binding is missing', () => {
    const incomplete: Partial<WorkerBindings> = { ...validBindings };
    delete incomplete.HYPERDRIVE;
    expect(() =>
      validateServerEnvironment(incomplete as WorkerBindings),
    ).toThrow('Missing required server binding: HYPERDRIVE');
  });

  it('rejects a malformed HYPERDRIVE value without printing it', () => {
    const malformed = {
      ...validBindings,
      HYPERDRIVE: { connectionString: 'https://user:secret@fixture.invalid' },
    };
    expect(() => validateServerEnvironment(malformed)).toThrow(
      /^Invalid server binding: HYPERDRIVE$/,
    );
  });

  it('requires one server-side Clerk verification credential', () => {
    const incomplete = { ...validBindings };
    delete incomplete.CLERK_SECRET_KEY;
    expect(() => validateServerEnvironment(incomplete)).toThrow(
      'CLERK_SECRET_KEY or CLERK_JWT_KEY',
    );
  });
});
