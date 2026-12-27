import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import type { CompiledRelease } from '../scripts/curriculum/compile';
import {
  readListeningDecisions,
  type ListeningDecisions,
} from '../scripts/curriculum/hsk-syllable-audio';

const decisionInput = z.discriminatedUnion('status', [
  z.strictObject({
    id: z.string(),
    status: z.literal('approved'),
    reviewer: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  }),
  z.strictObject({
    id: z.string(),
    status: z.literal('rejected'),
    reviewer: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    reason: z.string().trim().min(1).max(200),
  }),
  z.strictObject({ id: z.string(), status: z.literal('pending') }),
]);

/** Groups every reading by the clip it plays, starting from the lowest level. */
export function listeningClips({
  characters,
  readings,
  levels,
  audio,
}: CompiledRelease['snapshot']) {
  const ordinal = new Map(levels.map((row) => [row.code, row.ordinal]));
  const byCharacter = new Map(characters.map((row) => [row.id, row]));
  const clips = new Map(
    audio
      .filter(({ syllableOnly }) => syllableOnly)
      .map((asset) => [
        asset.id,
        {
          id: asset.id,
          key: asset.key,
          numbered: asset.numbered,
          speaker: asset.providerOrSpeaker,
          attribution: asset.attribution ?? '',
          review: asset.review,
          pinyin: '',
          level: Infinity,
          uses: [] as {
            id: string;
            glyph: string;
            sense: string;
            level: number;
          }[],
        },
      ]),
  );
  for (const reading of readings) {
    const clip = reading.audioId && clips.get(reading.audioId);
    if (!clip) continue;
    const character = byCharacter.get(reading.characterId)!;
    const level = ordinal.get(character.level)!;
    clip.pinyin = reading.pinyin;
    clip.level = Math.min(clip.level, level);
    clip.uses.push({
      id: reading.id,
      glyph: character.glyph,
      sense: reading.sense,
      level,
    });
  }
  return [...clips.values()]
    .filter(({ uses }) => uses.length)
    .map((clip) => {
      const { review, uses } = clip;
      uses.sort((a, b) => a.level - b.level);
      // An approval covers only the uses that the reviewer was shown.
      const covered =
        review.status === 'approved' &&
        uses.every(({ id }) => review.uses.some((use) => use.id === id));
      return {
        ...clip,
        review: undefined,
        status: covered ? ('approved' as const) : ('pending' as const),
      };
    })
    .sort(
      (a, b) => a.level - b.level || a.numbered.localeCompare(b.numbered, 'en'),
    );
}

/** Serves the clip list and saves decisions for the local listening page. */
export function listeningReview(
  { reviews }: { reviews?: string | undefined },
  compile: () => Promise<CompiledRelease>,
) {
  let clips = new Map<string, ReturnType<typeof listeningClips>[number]>();
  let writing = Promise.resolve();

  async function save(input: z.infer<typeof decisionInput>, path: string) {
    const decisions: ListeningDecisions = await readListeningDecisions(path);
    const reviewedAt = new Date().toISOString();
    if (input.status === 'pending') delete decisions[input.id];
    else
      decisions[input.id] =
        input.status === 'approved'
          ? {
              status: 'approved',
              reviewer: input.reviewer,
              reviewedAt,
              uses: clips
                .get(input.id)!
                .uses.map(({ id }) => ({ kind: 'reading' as const, id })),
            }
          : {
              status: 'rejected',
              reviewer: input.reviewer,
              reviewedAt,
              reason: input.reason,
            };
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path + '.tmp', JSON.stringify(decisions, null, 2) + '\n');
    await rename(path + '.tmp', path);
  }

  return async (request: Request, origin: string) => {
    if (request.method === 'GET') {
      const { snapshot } = await compile();
      const list = listeningClips(snapshot);
      clips = new Map(list.map((clip) => [clip.id, clip]));
      return Response.json({ clips: list });
    }
    if (request.method !== 'PUT' || request.headers.get('origin') !== origin)
      return Response.json({ error: 'Not allowed.' }, { status: 403 });
    const input = decisionInput.safeParse(await request.json());
    if (!input.success || !clips.has(input.data.id))
      return Response.json(
        { error: 'Reload the page and try again.' },
        { status: 400 },
      );
    if (!reviews)
      return Response.json(
        { error: 'Set UNWASH_HSK_AUDIO_REVIEWS to save decisions.' },
        { status: 409 },
      );
    const saved = writing.then(() => save(input.data, reviews));
    writing = saved.catch(() => undefined);
    try {
      await saved;
    } catch (error) {
      console.error('Unable to save the listening decision.', error);
      return Response.json(
        { error: 'The decision was not saved. Try again.' },
        { status: 500 },
      );
    }
    return Response.json({ status: input.data.status });
  };
}
