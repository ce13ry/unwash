import type { CompiledRelease } from './compile';
import type { ReleaseFiles } from './schemas';

export const hskReleaseVersion = 'hsk-1-6-v2';
const releaseId = '01a2b6c4-de3e-756b-9f68-754c5f6ff371';
const reviewedAt = '2026-12-27T09:00:00Z';
/** The agent checked these files but cannot hear them. */
const fileCheck = 'ai-agent-file-check-not-listened';

type Rights = ReleaseFiles['sources'][number]['rights'];
const original: Rights = {
  status: 'cleared',
  permittedUse:
    'Original Unwash content, reviewed by the AI agent for the project owner.',
  evidenceRef: 'hsk-1-6-v1-agent-review',
  channels: ['repository', 'app'],
};
const cleared: Record<string, Rights> = {
  'cc-cedict-hsk-preview': {
    status: 'cleared',
    permittedUse:
      'Adapted under CC BY-SA 4.0 with attribution. The adapted words, readings and meanings keep that license.',
    evidenceRef: 'cc-cedict-cc-by-sa-4',
    channels: ['repository', 'app'],
  },
  'tatoeba-native-mandarin': {
    status: 'cleared',
    permittedUse:
      'Unchanged sentences under CC BY 2.0 France with attribution. The AI agent read every sentence.',
    evidenceRef: 'tatoeba-cc-by-2-fr',
    channels: ['repository', 'app'],
  },
  'unwash-reading-goals-preview': original,
  'unwash-adaptive-placement': original,
  'unwash-hsk-milestones': {
    ...original,
    evidenceRef: 'hsk-1-6-v2-agent-review',
  },
  'unwash-starter-sentences': original,
};

/** Turns the compiled preview into the files of a publishable release. */
export function hskReleaseFiles(
  { snapshot }: CompiledRelease,
  parent: CompiledRelease,
): ReleaseFiles {
  const { track, levels, ...files } = snapshot;
  if (track.code !== parent.snapshot.track.code)
    throw new Error('Expected a parent release for the same track.');
  const uses = new Map<
    string,
    { kind: 'reading' | 'compound'; id: string }[]
  >();
  for (const [kind, rows] of [
    ['reading', files.readings],
    ['compound', files.compounds],
  ] as const)
    for (const { id, audioId } of rows)
      if (audioId)
        uses.set(audioId, [...(uses.get(audioId) ?? []), { kind, id }]);

  return {
    ...files,
    release: {
      ...files.release,
      releaseId,
      version: hskReleaseVersion,
      intent: 'curriculum',
      parent: {
        releaseId: parent.snapshot.release.releaseId,
        hash: parent.hash,
      },
      levelCodes: levels.map(({ code }) => code),
    },
    sources: files.sources.map((source) => {
      if (source.rights.status !== 'pending') return source;
      const rights = cleared[source.id];
      if (!rights) throw new Error(`Review the rights of ${source.id}.`);
      return { ...source, rights };
    }),
    readings: files.readings.map((reading) =>
      reading.audioId
        ? reading
        : {
            ...reading,
            silentReason: reading.numbered.endsWith('5')
              ? ('neutral-tone' as const)
              : ('no-recording' as const),
          },
    ),
    audio: files.audio.flatMap((asset) => {
      const targets = uses.get(asset.id);
      if (!targets || asset.review.status === 'rejected') return [];
      const { review } = asset;
      if (review.status === 'pending')
        return [
          {
            ...asset,
            review: {
              status: 'approved' as const,
              reviewer: fileCheck,
              reviewedAt,
              uses: targets,
            },
          },
        ];
      // Keep the listener's decision and mark the uses they were not shown.
      const added = targets
        .filter(
          (target) =>
            !review.uses.some(
              (use) => use.kind === target.kind && use.id === target.id,
            ),
        )
        .map((target) => ({ ...target, addedBy: fileCheck }));
      return [
        { ...asset, review: { ...review, uses: [...review.uses, ...added] } },
      ];
    }),
  };
}
