import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';
import { loadSentences, loadSnapshot } from './release-snapshot';

type Sentence = z.infer<typeof releaseFilesSchema.shape.sentences.element>;
type ReadingLesson = { releaseId: string; readingSentenceIds: string[] | null };

const readingContent = z.object({
  sentences: releaseFilesSchema.shape.sentences,
  characters: z.array(z.object({ id: z.string(), level: z.string() })),
  levels: z.array(z.object({ code: z.string(), ordinal: z.int() })),
});

export function selectReadingSentences(
  sentences: Sentence[],
  active: ReadonlySet<string>,
  learned: ReadonlySet<string>,
  unchecked: ReadonlySet<string> = new Set(),
) {
  const allowed = (id: string) => active.has(id) || learned.has(id);
  const candidates = sentences
    .filter(
      (sentence) =>
        (sentence.purpose === 'lesson' || sentence.purpose === 'recognition') &&
        sentence.prerequisiteIds.every(allowed) &&
        sentence.spans.every(({ characterId }) => allowed(characterId)),
    )
    .map((sentence) => ({
      sentence,
      coverage: new Set(
        sentence.spans
          .map(({ characterId }) => characterId)
          .filter((id) => active.has(id)),
      ),
    }))
    .filter(({ coverage }) => coverage.size > 0);
  const uncovered = new Set(active);
  const gaps = new Set(unchecked);
  const selected = new Set<string>();

  while (selected.size < 3 && candidates.length) {
    const score = (coverage: Set<string>) =>
      [...coverage].filter((id) => uncovered.has(id)).length;
    const fillers = ({ spans }: Sentence) =>
      new Set(
        spans
          .map(({ characterId }) => characterId)
          .filter((id) => gaps.has(id)),
      ).size;
    candidates.sort(
      (a, b) =>
        Number(a.sentence.purpose === 'recognition') -
          Number(b.sentence.purpose === 'recognition') ||
        score(b.coverage) - score(a.coverage) ||
        fillers(b.sentence) - fillers(a.sentence) ||
        b.coverage.size - a.coverage.size ||
        (a.sentence.purpose === 'recognition'
          ? b.sentence.spans.length - a.sentence.spans.length
          : 0) ||
        a.sentence.id.localeCompare(b.sentence.id, 'en'),
    );
    const { sentence, coverage } = candidates.shift()!;
    selected.add(sentence.id);
    for (const id of coverage) uncovered.delete(id);
    for (const { characterId } of sentence.spans) gaps.delete(characterId);
  }
  return sentences
    .filter(({ id }) => selected.has(id))
    .sort(
      (a, b) =>
        Number(a.purpose === 'recognition') -
        Number(b.purpose === 'recognition'),
    );
}

export async function getContextReading(
  database: NodePgDatabase,
  userId: string,
  { trackId, knownOrdinal }: { trackId: string; knownOrdinal: number },
  lesson: ReadingLesson,
  items: { characterId: string; alreadyKnown: boolean }[],
) {
  const active = new Set(
    items
      .filter(({ alreadyKnown }) => !alreadyKnown)
      .map(({ characterId }) => characterId),
  );
  if (!active.size || lesson.readingSentenceIds?.length === 0) return [];
  const release = readingContent.parse({
    ...(await loadSnapshot(database, lesson.releaseId)),
    sentences: await loadSentences(database, lesson.releaseId),
  });
  const ordinals = new Map(
    release.levels.map(({ code, ordinal }) => [code, ordinal]),
  );
  const { sentences } = release;
  const { rows: states } = await database.execute<{
    character_id: string;
    state: string;
  }>(sql`
    select character_id, state from unwash.user_characters
    where user_id = ${userId} and track_id = ${trackId}
  `);
  const recorded = new Set(states.map(({ character_id }) => character_id));
  // Characters from known levels need no record until they are sent back.
  const assumed = release.characters.flatMap(({ id, level }) => {
    const ordinal = ordinals.get(level) ?? Infinity;
    return ordinal <= knownOrdinal && !recorded.has(id)
      ? [{ id, ordinal }]
      : [];
  });
  const known = new Set([
    ...states
      .filter(({ state }) => state === 'learned')
      .map(({ character_id }) => character_id),
    ...assumed.map(({ id }) => id),
  ]);
  // Characters at the learner's own level that no finished lesson has shown
  // yet. Favoring them as fillers turns each reading into a check for gaps.
  async function uncheckedCharacters() {
    const current = assumed.filter(({ ordinal }) => ordinal === knownOrdinal);
    if (!current.length) return new Set<string>();
    const { rows } = await database.execute<{ id: string }>(sql`
      select distinct unnest(reading_sentence_ids) as id from unwash.lesson_instances
      where user_id = ${userId} and track_id = ${trackId} and completed_at is not null
    `);
    const read = new Set(rows.map(({ id }) => id));
    const shown = new Set(
      sentences
        .filter(({ id }) => read.has(id))
        .flatMap(({ spans }) => spans.map(({ characterId }) => characterId)),
    );
    return new Set(current.map(({ id }) => id).filter((id) => !shown.has(id)));
  }
  const pinned = lesson.readingSentenceIds;
  const selected = pinned
    ? pinned.map((id) => {
        const sentence = sentences.find((entry) => entry.id === id);
        if (!sentence)
          throw new Error(
            'Reading sentence is missing from its pinned release.',
          );
        return sentence;
      })
    : selectReadingSentences(
        sentences,
        active,
        known,
        await uncheckedCharacters(),
      );
  return selected.map(({ id, text, spans, purpose }) => ({
    id,
    text,
    ...(purpose === 'recognition' && { recognition: true as const }),
    spans: spans.map(({ start, end, characterId }) => ({
      start,
      end,
      characterId,
    })),
  }));
}
