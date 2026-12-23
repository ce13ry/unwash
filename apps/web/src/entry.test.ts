import { describe, expect, it } from 'vitest';
import { S01_PREVIEW_HARNESS_PATH, shouldLoadS01PreviewHarness } from './entry';

describe('S01 preview harness entry boundary', () => {
  it('loads only at the dedicated preview path in a preview build', () => {
    expect(
      shouldLoadS01PreviewHarness('preview', S01_PREVIEW_HARNESS_PATH),
    ).toBe(true);
    expect(shouldLoadS01PreviewHarness('preview', '/')).toBe(false);
    expect(shouldLoadS01PreviewHarness('local', S01_PREVIEW_HARNESS_PATH)).toBe(
      false,
    );
    expect(
      shouldLoadS01PreviewHarness('production', S01_PREVIEW_HARNESS_PATH),
    ).toBe(false);
  });
});
