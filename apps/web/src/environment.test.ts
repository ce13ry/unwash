import { describe, expect, it } from 'vitest';
import { validatePublicEnvironment } from './environment';

describe('public environment validation', () => {
  it('accepts only explicit public configuration', () => {
    expect(
      validatePublicEnvironment({
        VITE_APP_ENV: 'preview',
        VITE_CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
      }),
    ).toEqual({
      appEnvironment: 'preview',
      clerkPublishableKey: 'pk_test_fixture',
    });
  });

  it('reports a missing variable by name without values', () => {
    expect(() => validatePublicEnvironment({ VITE_APP_ENV: 'local' })).toThrow(
      'VITE_CLERK_PUBLISHABLE_KEY',
    );
  });
});
