import { releaseFilesSchema } from '../scripts/curriculum/schemas';

/** Makes accidental changes to shared content fail in tests. */
function deepFreeze(value: unknown) {
  if (
    typeof value !== 'object' ||
    value === null ||
    value instanceof Error ||
    Object.isFrozen(value)
  )
    return;
  Object.freeze(value);
  Object.values(value).forEach(deepFreeze);
}

/**
 * Runs a check once for each loaded release and reuses the result. Checking all
 * of HSK 1–6 takes tens of milliseconds, and a published release never changes.
 * Every request shares the result, so callers must not modify it.
 */
export function oncePerRelease<T>(check: (snapshot: object) => T) {
  // An entry goes away with its snapshot.
  const results = new WeakMap<object, { value: T }>();
  return (snapshot: object) => {
    const known = results.get(snapshot);
    if (known) return known.value;
    const value = check(snapshot);
    if (process.env.NODE_ENV === 'test') deepFreeze(value);
    results.set(snapshot, { value });
    return value;
  };
}

type Files = typeof releaseFilesSchema.shape;
type Part =
  | 'characters'
  | 'readings'
  | 'compounds'
  | 'audio'
  | 'sentences'
  | 'milestones';

function part<Name extends Part>(name: Name) {
  const schema: Files[Name] = releaseFilesSchema.shape[name];
  type Result = ReturnType<Files[Name]['safeParse']>;
  type Data = Extract<Result, { success: true }>['data'];
  const safeParse = oncePerRelease(
    (snapshot) =>
      schema.safeParse((snapshot as Record<string, unknown>)[name]) as Result,
  );
  return {
    safeParse,
    parse(snapshot: object | undefined): Data {
      if (!snapshot) throw new Error('The pinned release is unavailable.');
      const result = safeParse(snapshot);
      if (!result.success) throw result.error;
      return result.data as Data;
    },
  };
}

/** The checked parts of a release from `loadSnapshot`. */
export const releaseContent = {
  characters: part('characters'),
  readings: part('readings'),
  compounds: part('compounds'),
  audio: part('audio'),
  sentences: part('sentences'),
  milestones: part('milestones'),
};
