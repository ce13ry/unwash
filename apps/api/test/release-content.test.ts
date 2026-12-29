import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { compileRelease } from '../scripts/curriculum/compile';
import { oncePerRelease, releaseContent } from '../src/release-content';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));

describe('release content', () => {
  it('checks each release once', () => {
    const check = vi.fn((snapshot: object) => ({ snapshot }));
    const read = oncePerRelease(check);
    const [first, second] = [{ id: 1 }, { id: 2 }];
    expect(read(first)).toBe(read(first));
    expect(read(second).snapshot).toBe(second);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('does not keep the result of a check that throws', () => {
    const check = vi
      .fn<() => string>()
      .mockImplementationOnce(() => {
        throw new Error('Failed');
      })
      .mockReturnValue('ok');
    const read = oncePerRelease(check);
    const snapshot = {};
    expect(() => read(snapshot)).toThrow('Failed');
    expect(read(snapshot)).toBe('ok');
  });

  it('shares read-only content and rejects invalid content every time', async () => {
    const { snapshot } = await compileRelease(
      root,
      join(root, 'releases/mandarin-simplified/s04-transit-v1'),
    );
    const characters = releaseContent.characters.parse(snapshot);
    expect(characters).toEqual(snapshot.characters);
    expect(releaseContent.characters.parse(snapshot)).toBe(characters);
    expect(() => characters.reverse()).toThrow(TypeError);
    expect(() => {
      characters[0]!.gloss = 'changed';
    }).toThrow(TypeError);

    const invalid = { characters: [{ id: 'han-8eca' }] };
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(() => releaseContent.characters.parse(invalid)).toThrow();
      expect(releaseContent.characters.safeParse(invalid).success).toBe(false);
    }
    expect(() => releaseContent.characters.parse(undefined)).toThrow(
      'unavailable',
    );
  });
});
