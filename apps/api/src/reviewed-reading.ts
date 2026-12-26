import type { z } from 'zod';
import type { releaseFilesSchema } from '../scripts/curriculum/schemas';

type Reading = z.infer<typeof releaseFilesSchema.shape.readings.element>;
type AudioAsset = z.infer<typeof releaseFilesSchema.shape.audio.element>;

export function approvedReadingAudio(
  glyph: string,
  reading: Reading,
  assets: ReadonlyMap<string, AudioAsset>,
) {
  const asset = reading.audioId && assets.get(reading.audioId);
  return asset &&
    asset.key === 'pronunciation/sha256/' + reading.audioId + '.mp3' &&
    asset.numbered === reading.numbered &&
    (asset.syllableOnly
      ? asset.source === 'licensed-recording' &&
        asset.targetText === reading.numbered
      : asset.targetText === glyph) &&
    asset.review.status === 'approved' &&
    asset.review.uses.some(
      ({ kind, id }) => kind === 'reading' && id === reading.id,
    )
    ? asset.key
    : null;
}
