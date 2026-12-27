import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { sha256 } from './compile';
import { releaseFilesSchema, type ReleaseFiles } from './schemas';

const commit = '3b48e380c5eb5d23c1d3d815d52c182a812c81c8';
const sourceId = 'audio-cmn-syllables';
const formats = {
  // MPEG-1 and MPEG-2 Layer III: kbit/s, Hz and samples per frame.
  0xfa: {
    bitrates: [
      0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
    ],
    sampleRates: [44_100, 48_000, 32_000],
    samples: 1152,
  },
  0xf2: {
    bitrates: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    sampleRates: [22_050, 24_000, 16_000],
    samples: 576,
  },
};

/** Adds up the frames, since the pinned set uses variable bitrates. */
export function mp3Duration(bytes: Uint8Array) {
  let offset = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33)
    offset =
      10 + [6, 7, 8, 9].reduce((size, index) => size * 128 + bytes[index]!, 0);
  let seconds = 0;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const format = formats[(bytes[offset + 1]! & 0xfe) as keyof typeof formats];
    const header = bytes[offset + 2]!;
    const bitrate = format?.bitrates[header >> 4];
    const sampleRate = format?.sampleRates[(header >> 2) & 3];
    if (!format || !bitrate || !sampleRate) break;
    const end =
      offset +
      Math.floor((format.samples * 125 * bitrate) / sampleRate) +
      ((header >> 1) & 1);
    // The first frame can hold encoder details instead of sound.
    const tag = Buffer.from(bytes.subarray(offset, offset + 48));
    if (!tag.includes('Xing') && !tag.includes('Info'))
      seconds += format.samples / sampleRate;
    offset = end;
  }
  if (!seconds) throw new Error('Expected an MPEG Layer III recording.');
  return Math.round(seconds * 1000);
}

/**
 * The set spells ü as v. Its neutral-tone files are not usable syllables, so
 * those readings stay silent instead of playing a full tone.
 */
export function syllableFile(numbered: string, files: ReadonlySet<string>) {
  if (numbered.endsWith('5')) return;
  const name = numbered.replaceAll('ü', 'v');
  // It files ju4 under jv4.
  return [name, name.replace(/^([jqxy])u/u, '$1v')]
    .map((syllable) => `cmn-${syllable}.mp3`)
    .find((file) => files.has(file));
}

type AudioAsset = ReleaseFiles['audio'][number];
/** Listening decisions, keyed by the exact clip's hash. */
export const decisionsSchema = z.record(
  z.string().regex(/^[a-f0-9]{64}$/),
  releaseFilesSchema.shape.audio.element.shape.review,
);
export type ListeningDecisions = z.infer<typeof decisionsSchema>;

const weiGaoSchema = z.array(
  z.strictObject({
    file: z.string().regex(/^wei-gao-[a-z]+[1-5]\.mp3$/),
    numbered: z.string(),
    spoken: z.string(),
    originLocator: z.string(),
    originalSha256: z.string(),
    processing: z.string(),
  }),
);
export type WeiGaoClip = z.infer<typeof weiGaoSchema>[number];

async function readJson(path: string) {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as unknown;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

export async function readListeningDecisions(path: string | undefined) {
  return decisionsSchema.parse((path && (await readJson(path))) || {});
}

/**
 * Gives each reading a recording of its syllable. Wei Gao's voice comes first,
 * as in the approved clips, then Audio-CMN. A rejected clip is passed over.
 * Clips are keyed by content hash, so the preview can serve them like R2 does.
 */
export async function attachSyllableAudio(
  directory: string,
  readings: ReleaseFiles['readings'],
  existing: ReleaseFiles['audio'],
  decisions: ListeningDecisions = {},
) {
  const files = new Set(await readdir(directory));
  const weiGao = new Map(
    weiGaoSchema
      .parse((await readJson(join(directory, 'wei-gao.json'))) ?? [])
      .map((clip) => [clip.numbered, clip]),
  );
  const reviewed = (asset: AudioAsset): AudioAsset =>
    asset.review.status === 'pending' && decisions[asset.id]
      ? { ...asset, review: decisions[asset.id]! }
      : asset;
  const audio = new Map(
    existing.map((asset) => [asset.id, reviewed(asset)] as const),
  );
  const loaded = new Map<string, AudioAsset>();

  async function load(
    file: string,
    numbered: string,
    details: Pick<
      AudioAsset,
      'originUrl' | 'attribution' | 'providerOrSpeaker' | 'voiceVersion'
    > &
      Partial<AudioAsset> & { sourceId: string; prompt: string },
  ) {
    const cached = loaded.get(file);
    if (cached) return cached;
    const bytes = await readFile(join(directory, file));
    const id = sha256(bytes);
    const asset =
      audio.get(id) ??
      reviewed({
        id,
        key: `pronunciation/sha256/${id}.mp3`,
        bytes: bytes.length,
        mimeType: 'audio/mpeg',
        durationMs: mp3Duration(bytes),
        source: 'licensed-recording',
        modelVersion: 'human-recording',
        locale: 'cmn',
        targetText: numbered,
        syllableOnly: true,
        numbered,
        inputFingerprint: sha256(
          JSON.stringify([
            details.voiceVersion,
            file,
            numbered,
            ...(details.processing ? [details.processing] : []),
          ]),
        ),
        review: { status: 'pending' },
        ...details,
      });
    loaded.set(file, asset);
    return asset;
  }

  async function choose(numbered: string) {
    const clip = weiGao.get(numbered);
    if (clip) {
      const asset = await load(clip.file, numbered, {
        originUrl:
          'https://github.com/trevorld/mandarin_audio_utilities/blob/master/cc_README.rst#base-audo-libre-de-mots-chinois-shtooka-balm-hsk1',
        originLocator: clip.originLocator,
        originalSha256: clip.originalSha256,
        processing: clip.processing,
        attribution:
          'Wei Gao and Nicolas Vion, Shtooka (2006) / CC BY 2.0 France',
        providerOrSpeaker: 'wei-gao',
        voiceVersion: 'shtooka-balm-hsk1-2006',
        prompt: clip.spoken,
        sourceId: 'wei-gao-shtooka-hsk1',
      });
      if (asset.review.status !== 'rejected') return asset;
    }
    const file = syllableFile(numbered, files);
    if (!file) return;
    const asset = await load(file, numbered, {
      originUrl: `https://github.com/hugolpz/audio-cmn/blob/${commit}/64k/syllabs/${file}`,
      attribution:
        'Chen Wang and Hugo Pierre Lopez, Audio-CMN (2015), CC BY-SA 4.0',
      providerOrSpeaker: 'chen-wang',
      voiceVersion: commit,
      prompt: numbered,
      sourceId,
    });
    return asset.review.status === 'rejected' ? undefined : asset;
  }

  const attached: ReleaseFiles['readings'] = [];
  for (const reading of readings) {
    const current = reading.audioId && audio.get(reading.audioId);
    if (current && current.review.status === 'approved') {
      attached.push(reading);
      continue;
    }
    const asset = await choose(reading.numbered);
    if (asset) audio.set(asset.id, asset);
    const kept =
      current && current.review.status !== 'rejected' ? current.id : null;
    attached.push({ ...reading, audioId: asset?.id ?? kept });
  }
  return { readings: attached, audio: [...audio.values()] };
}
