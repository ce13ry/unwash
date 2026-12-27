import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { z } from 'zod';
import { releaseFilesSchema } from '../scripts/curriculum/schemas';

type Sentence = z.infer<typeof releaseFilesSchema.shape.sentences.element>;
type ReadingLesson = { releaseId: string; readingSentenceIds: string[] | null };

export function selectReadingSentences(
  sentences: Sentence[],
  active: ReadonlySet<string>,
  learned: ReadonlySet<string>,
) {
  const allowed = (id: string) => active.has(id) || learned.has(id);
  const candidates = sentences
    .filter(
      (sentence) =>
        sentence.purpose === 'lesson' &&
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
  const selected = new Set<string>();

  while (selected.size < 3 && candidates.length) {
    const score = (coverage: Set<string>) =>
      [...coverage].filter((id) => uncovered.has(id)).length;
    candidates.sort(
      (a, b) =>
        score(b.coverage) - score(a.coverage) ||
        b.coverage.size - a.coverage.size ||
        a.sentence.id.localeCompare(b.sentence.id, 'en'),
    );
    const { sentence, coverage } = candidates.shift()!;
    selected.add(sentence.id);
    for (const id of coverage) uncovered.delete(id);
  }
  return sentences.filter(({ id }) => selected.has(id));
}

export async function getContextReading(
  database: NodePgDatabase,
  userId: string,
  { trackId, startOrdinal }: { trackId: string; startOrdinal: number },
  lesson: ReadingLesson,
  items: { characterId: string; alreadyKnown: boolean }[],
) {
  const active = new Set(
    items
      .filter(({ alreadyKnown }) => !alreadyKnown)
      .map(({ characterId }) => characterId),
  );
  if (!active.size || lesson.readingSentenceIds?.length === 0) return [];
  const {
    rows: [release],
  } = await database.execute<{ sentences: unknown; assumed: string[] }>(sql`
    select snapshot -> 'sentences' as sentences, array(
      select character ->> 'id' from jsonb_array_elements(snapshot -> 'characters') as character
      join jsonb_array_elements(snapshot -> 'levels') as level on level ->> 'code' = character ->> 'level'
      where (level ->> 'ordinal')::integer < ${startOrdinal}
    ) as assumed
    from unwash.curriculum_releases where id = ${lesson.releaseId}
  `);
  const sentences = releaseFilesSchema.shape.sentences.parse(
    release?.sentences,
  );
  const { rows: states } = await database.execute<{ character_id: string }>(sql`
    select character_id from unwash.user_characters
    where user_id = ${userId} and track_id = ${trackId} and state = 'learned'
  `);
  const learned = new Set(states.map(({ character_id }) => character_id));
  const protectedIds = new Set(
    items
      .filter(({ alreadyKnown }) => alreadyKnown)
      .map(({ characterId }) => characterId),
  );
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
        new Set([...learned, ...(release?.assumed ?? [])]),
      );
  // Characters below the starting level are readable but have no learner record to re-queue.
  return selected.map(({ id, text, spans }) => ({
    id,
    text,
    spans: spans.map(({ start, end, characterId }) => ({
      start,
      end,
      characterId,
      selectable:
        !protectedIds.has(characterId) &&
        (active.has(characterId) || learned.has(characterId)),
    })),
  }));
}
