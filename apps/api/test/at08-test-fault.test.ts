import { expect, it } from 'vitest';

// AT-08 evidence-only fault. Must never reach main.
it('AT-08 deliberate failing assertion', () => {
  expect(1 + 1).toBe(3);
});
