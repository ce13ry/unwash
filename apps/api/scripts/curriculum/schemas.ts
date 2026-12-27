import { z } from 'zod';

const text = z
  .string()
  .min(1)
  .refine(
    (value) =>
      !/[\uD800-\uDFFF\0]/u.test(value) && value === value.normalize('NFC'),
    'Use well-formed NFC text without NUL characters.',
  );
const slug = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const version = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/);
const ordinal = z.number().int().min(1).max(32767);
const han = z.string().regex(/^\p{Unified_Ideograph}$/u);
const numbered = z.string().regex(/^[a-zü]+[1-5](?: [a-zü]+[1-5])*$/);
const trackCode = z.enum(['mandarin-simplified', 'mandarin-traditional']);
const sourceId = { sourceId: slug };

export const entityKinds = [
  'characters',
  'readings',
  'compounds',
  'sentences',
  'milestones',
  'audio',
  'placement',
  'legacy-hsk',
  'sources',
] as const;
export const fileNames = ['release', ...entityKinds, 'week'] as const;

export const tracksSchema = z
  .array(
    z.discriminatedUnion('code', [
      z.strictObject({
        code: z.literal('mandarin-simplified'),
        languageTag: z.literal('zh-Hans'),
      }),
      z.strictObject({
        code: z.literal('mandarin-traditional'),
        languageTag: z.literal('zh-Hant'),
      }),
    ]),
  )
  .length(2);

export const levelsSchema = z
  .array(
    z.strictObject({
      trackCode,
      code: slug,
      ordinal,
      label: text.max(100),
      hskBand: z.enum(['1', '2', '3', '4', '5', '6', '7-9']),
    }),
  )
  .min(1);

const pronunciation = { numbered, pinyin: text, zhuyin: text };
const characterUse = { characterId: slug, readingId: slug };
const span = z.strictObject({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  surface: han,
  ...characterUse,
});
// A later reviewer can extend an approved clip to another use of its syllable.
const addedBy = slug.optional();
const targetUse = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('reading'), id: slug, addedBy }),
  z.strictObject({ kind: z.literal('compound'), id: slug, addedBy }),
]);
const placementBase = {
  id: slug,
  setVersion: slug,
  prompt: text,
  order: z.number().int().positive(),
  ...sourceId,
};
const review = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('pending') }),
  z.strictObject({
    status: z.literal('rejected'),
    reviewer: slug,
    reviewedAt: z.iso.datetime(),
    reason: text,
  }),
  z.strictObject({
    status: z.literal('approved'),
    reviewer: slug,
    reviewedAt: z.iso.datetime(),
    uses: z.array(targetUse).min(1),
  }),
]);

export const releaseFilesSchema = z.strictObject({
  release: z.strictObject({
    schemaVersion: z.literal(1),
    releaseId: z.uuidv7(),
    trackCode,
    version,
    parent: z.strictObject({ releaseId: z.uuidv7(), hash }).nullable(),
    intent: z.enum(['fixture', 'curriculum', 'preview']),
    crosswalkVersion: slug,
    levelCodes: z.array(slug).min(1),
    sourceIds: z.array(slug).min(1),
    files: z
      .array(z.enum([...entityKinds, 'week']))
      .length(entityKinds.length + 1),
  }),
  characters: z
    .array(
      z.strictObject({
        id: slug,
        glyph: han,
        level: slug,
        gloss: text,
        rank: z.number().int().positive(),
        rationale: text,
        prerequisiteIds: z.array(slug),
        primaryReadingId: slug,
        counterpartId: slug.optional(),
        ...sourceId,
        coverage: z.discriminatedUnion('status', [
          z.strictObject({ status: z.literal('pending'), ...sourceId }),
          z.strictObject({
            status: z.literal('verified'),
            ...sourceId,
            locator: text,
            type: z.enum(['character', 'vocabulary', 'task', 'topic']),
            hskBand: z.enum(['1', '2', '3', '4', '5', '6', '7-9']),
            correspondence: z.enum([
              'source-form',
              'reviewed-script-counterpart',
            ]),
          }),
        ]),
      }),
    )
    .min(1),
  readings: z
    .array(
      z.strictObject({
        id: slug,
        characterId: slug,
        sense: text,
        ...pronunciation,
        audioId: hash.nullable(),
        // Says why a reading is silent on purpose.
        silentReason: z.enum(['neutral-tone', 'no-recording']).optional(),
        ...sourceId,
      }),
    )
    .min(1),
  compounds: z
    .array(
      z.strictObject({
        id: slug,
        text,
        ...pronunciation,
        gloss: text.optional(),
        ...sourceId,
        uses: z
          .array(
            z.strictObject({
              ...characterUse,
              override: z.strictObject({ numbered, reason: text }).optional(),
            }),
          )
          .min(2),
        cards: z
          .array(
            z.strictObject({
              characterId: slug,
              order: z.number().int().positive(),
            }),
          )
          .min(1),
        audioId: hash.nullable(),
      }),
    )
    .min(1),
  sentences: z
    .array(
      z.strictObject({
        id: slug,
        text,
        level: slug,
        purpose: z.enum(['lesson', 'placement', 'milestone', 'recognition']),
        prerequisiteIds: z.array(slug),
        spans: z.array(span).min(1),
        ...sourceId,
      }),
    )
    .min(1),
  milestones: z
    .array(
      z.strictObject({
        id: slug,
        minLevel: slug,
        maxLevel: slug,
        goal: text,
        action: text,
        characterIds: z.array(slug).min(1),
        challenge: z
          .strictObject({ sentenceId: slug, prompt: text, answer: text })
          .optional(),
        ...sourceId,
      }),
    )
    .min(1),
  audio: z.array(
    z.strictObject({
      id: hash,
      key: text,
      bytes: z.number().int().positive(),
      mimeType: z.literal('audio/mpeg'),
      durationMs: z.number().int().positive(),
      source: z.enum(['tts', 'recording', 'licensed-recording']),
      originUrl: z.url({ protocol: /^https$/ }).optional(),
      originLocator: text.optional(),
      originalSha256: hash.optional(),
      processing: text.optional(),
      attribution: text.optional(),
      providerOrSpeaker: slug,
      voiceVersion: text,
      modelVersion: text,
      locale: text,
      targetText: text,
      syllableOnly: z.boolean().optional(),
      numbered,
      prompt: text,
      contextualOverride: text.optional(),
      inputFingerprint: hash,
      ...sourceId,
      review,
    }),
  ),
  placement: z
    .array(
      z.discriminatedUnion('step', [
        z.strictObject({
          ...placementBase,
          step: z.literal('self-estimate'),
          options: z
            .array(
              z.strictObject({
                id: slug,
                label: text,
                legacyId: slug.optional(),
              }),
            )
            .min(2),
        }),
        z.strictObject({
          ...placementBase,
          step: z.literal('practical'),
          level: slug.optional(),
          options: z
            .array(
              z.strictObject({
                id: slug,
                label: text,
              }),
            )
            .min(2),
        }),
        z.strictObject({
          ...placementBase,
          step: z.literal('level-choice'),
          options: z.array(z.strictObject({ id: slug, label: text })).min(2),
        }),
        z.strictObject({
          ...placementBase,
          step: z.literal('edge'),
          sentenceId: slug,
          level: slug,
        }),
      ]),
    )
    .min(1),
  'legacy-hsk': z.array(
    z.strictObject({
      id: slug,
      scale: z.literal('hsk-legacy-1-6'),
      legacyLevel: z.number().int().min(1).max(6),
      ...sourceId,
      locator: text,
      rationale: text,
      status: z.enum(['reviewed', 'provisional', 'unmapped']),
      range: z.strictObject({ min: slug, max: slug }).nullable(),
    }),
  ),
  sources: z
    .array(
      z.strictObject({
        id: slug,
        title: text,
        publisher: text,
        version: text,
        url: z.url({ protocol: /^https$/ }).optional(),
        locator: text.optional(),
        accessedOn: z.iso.date(),
        attribution: text.optional(),
        rights: z.discriminatedUnion('status', [
          z.strictObject({
            status: z.literal('reference-only'),
            permittedUse: text,
          }),
          z.strictObject({ status: z.literal('pending'), permittedUse: text }),
          z.strictObject({
            status: z.literal('cleared'),
            permittedUse: text,
            evidenceRef: slug,
            channels: z
              .array(z.enum(['repository', 'app', 'public-media']))
              .min(1),
          }),
        ]),
      }),
    )
    .min(1),
  week: z
    .strictObject({
      milestoneId: slug,
      knownCharacterIds: z.array(slug),
      weekdays: z
        .array(
          z.strictObject({
            day: z.enum([
              'monday',
              'tuesday',
              'wednesday',
              'thursday',
              'friday',
              'saturday',
            ]),
            characterIds: z.array(slug).length(5),
            sentenceIds: z.array(slug).length(3),
          }),
        )
        .length(6),
      sunday: z.strictObject({
        repeatExposureIds: z.array(slug).min(1),
        expectedCharacterIds: z.array(slug).length(30),
        expectEmptyWeek: z.literal(true),
      }),
    })
    .nullable(),
});

export type ReleaseFiles = z.infer<typeof releaseFilesSchema>;
export type Tracks = z.infer<typeof tracksSchema>;
export type Levels = z.infer<typeof levelsSchema>;
