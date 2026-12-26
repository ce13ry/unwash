import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { v7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compileRelease } from '../scripts/curriculum/compile';
import { loadMigrations, runMigrations } from '../scripts/migration-runner';
import { createApp } from '../src/app';
import type { getDatabase } from '../src/database/client';
import {
  getAllDeck,
  listLibrary,
  plainReading,
  sendBackToLearn,
} from '../src/library';
import {
  disposableDatabase,
  fixture,
  seedFoundation,
  testDatabaseUrl,
} from './database-fixtures';

const root = fileURLToPath(new URL('../../../curriculum/', import.meta.url));
const size = 1_500;
type Snapshot = Awaited<ReturnType<typeof compileRelease>>['snapshot'];

it.each([
  ['chē', 'che'],
  ['Che1', 'che'],
  ['lǜ sè', 'luse'],
  ['lv', 'lu'],
  ['ㄔㄜˋ ㄓㄢˋ', 'ㄔㄜㄓㄢ'],
  ['˙ㄇㄚ', 'ㄇㄚ'],
])('compares %s without tones', (value, plain) => {
  expect(plainReading(value)).toBe(plain);
});

// Generated content for scale checks only. It is not reviewed curriculum.
function generatedLibrary(reviewed: Snapshot): Snapshot {
  const characters = [...reviewed.characters];
  const readings = [...reviewed.readings];
  const compounds = [...reviewed.compounds];
  const used = new Set(characters.map(({ glyph }) => glyph));
  const finals = ['ā', 'á', 'ǎ', 'à'];
  for (let code = 0x4e00; characters.length < size; code += 1) {
    const glyph = String.fromCodePoint(code);
    if (used.has(glyph)) continue;
    const index = characters.length;
    const id = 'gen-' + code.toString(16);
    const readingId = id + '-reading';
    characters.push({
      ...reviewed.characters[0]!,
      id,
      glyph,
      gloss: 'generated ' + index,
      level: reviewed.levels[index % reviewed.levels.length]!.code,
      rank: index + 1_000,
      primaryReadingId: readingId,
      prerequisiteIds: [],
    });
    const pronunciation = {
      numbered: 'ba' + ((index % 4) + 1),
      pinyin: 'b' + finals[index % 4]!,
      zhuyin: 'ㄅㄚ' + ['', 'ˊ', 'ˇ', 'ˋ'][index % 4]!,
    };
    readings.push({
      ...reviewed.readings[0]!,
      ...pronunciation,
      id: readingId,
      characterId: id,
      audioId: null,
    });
    compounds.push({
      ...reviewed.compounds[0]!,
      ...pronunciation,
      id: id + '-word',
      text: glyph + glyph,
      uses: [
        { characterId: id, readingId },
        { characterId: id, readingId },
      ],
      cards: [{ characterId: id, order: 1 }],
      audioId: null,
    });
  }
  return {
    ...reviewed,
    release: { ...reviewed.release, releaseId: v7(), version: 'generated.1' },
    characters,
    readings,
    compounds,
  };
}

describe.runIf(Boolean(testDatabaseUrl))('P4-B library', () => {
  let db: Awaited<ReturnType<typeof disposableDatabase>>;
  let runtime: Pool;
  let database: ReturnType<typeof getDatabase>;
  let app: ReturnType<typeof createApp>;
  let snapshot: Snapshot;
  let reviewed: Snapshot;

  function call(procedure: string, auth: string, input?: object) {
    return app.request(
      '/api/trpc/' + procedure,
      {
        headers: { authorization: auth, 'content-type': 'application/json' },
        ...(input ? { method: 'POST', body: JSON.stringify(input) } : {}),
      },
      {
        APP_ENV: 'local',
        CLERK_AUTHORIZED_PARTIES: 'http://localhost:5173',
        CLERK_PUBLISHABLE_KEY: 'pk_test_fixture',
        CLERK_SECRET_KEY: 'sk_test_fixture',
        DATABASE_URL: 'postgresql://fixture.invalid/unwash',
      },
    );
  }

  async function publish(content: Snapshot) {
    await db.pool.query(
      `insert into unwash.curriculum_releases (id, track_id, version, snapshot, content_hash, publication_evidence)
       values ($1, $2, $3, $4, md5($3) || md5($3), jsonb_build_object('candidateHash', md5($3) || md5($3), 'reportHash', repeat('b', 64), 'reviewer', 'local-test-fixture'))`,
      [
        content.release.releaseId,
        fixture.simplified,
        content.release.version,
        content,
      ],
    );
  }
  async function activate({ release }: Snapshot) {
    await db.pool.query(
      `insert into unwash.active_curriculum_releases (track_id, release_id) values ($1, $2)
       on conflict (track_id) do update set release_id = excluded.release_id`,
      [fixture.simplified, release.releaseId],
    );
  }

  /** Records the characters as learned in order, ten per day. */
  async function learner(subject: string, ids: string[]) {
    const id = v7();
    await db.pool.query(
      "insert into unwash.users (id, clerk_user_id, timezone, onboarding_status) values ($1, $2, 'UTC', 'completed')",
      [id, subject],
    );
    await db.pool.query(
      `insert into unwash.learning_profiles (user_id, track_id, pronunciation_system, start_level_ordinal, target_level_ordinal,
         daily_bundle_size, placement_algorithm_version, placement_locked_at, learning_started_at)
       values ($1, $2, 'pinyin', 1, 2, 5, 'test', '2020-01-01', '2020-01-01')`,
      [id, fixture.simplified],
    );
    await db.pool.query(
      `with learned as (
         select character_id, ordinality as place, (ordinality - 1) / 10 as day
         from unnest($3::text[]) with ordinality as chosen(character_id, ordinality)
       ), lessons as (
         insert into unwash.lesson_instances (id, user_id, local_date, timezone, track_id, release_id, assigned_at, completed_at)
         select gen_random_uuid(), $1, date '2020-01-01' + day::int, 'UTC', $2, $4, now(), now()
         from (select distinct day from learned) as days
         returning id, local_date
       ), states as (
         insert into unwash.user_characters (user_id, track_id, character_id, state, queue_priority)
         select $1, $2, character_id, 'learned', 0 from learned
       )
       insert into unwash.learning_events (lesson_id, character_id, kind)
       select lessons.id, character_id, 'character_learned' from learned
       join lessons on lessons.local_date = date '2020-01-01' + day::int order by place`,
      [id, fixture.simplified, ids, snapshot.release.releaseId],
    );
    return id;
  }

  async function pages(
    userId: string,
    input: Omit<Parameters<typeof listLibrary>[2], 'cursor'>,
    between?: (page: number, seen: string[]) => Promise<void>,
  ) {
    const seen: string[] = [];
    let cursor: Awaited<ReturnType<typeof listLibrary>>['nextCursor'] = null;
    for (let page = 0; ; page += 1) {
      const result = await listLibrary(database, userId, {
        ...input,
        ...(cursor ? { cursor } : {}),
      });
      seen.push(...result.items.map(({ characterId }) => characterId));
      cursor = result.nextCursor;
      if (!cursor) return seen;
      await between?.(page, seen);
    }
  }

  beforeAll(async () => {
    db = await disposableDatabase();
    await runMigrations(db.connection, await loadMigrations());
    await seedFoundation(db.pool);
    reviewed = (
      await compileRelease(
        root,
        join(root, 'releases', 'mandarin-simplified', 's04-transit-v1'),
      )
    ).snapshot;
    snapshot = generatedLibrary(reviewed);
    await publish(snapshot);
    await activate(snapshot);
    runtime = new Pool({ ...db.connection, options: '-c role=unwash_api' });
    database = drizzle(runtime);
    app = createApp({
      database: () => database,
      verifyAuth: async (request) => {
        const auth = request.headers.get('authorization');
        return auth ? { subject: auth } : null;
      },
    });
  });

  afterAll(async () => {
    await runtime?.end();
    await db?.close();
  });

  it('pages through a 1,500-character library in every order without repeats', async () => {
    const ids = snapshot.characters.map(({ id }) => id);
    const userId = await learner('scale', ids);
    expect(await pages(userId, { sort: 'recent' })).toEqual([...ids].reverse());
    const rank = new Map(snapshot.characters.map((row) => [row.id, row]));
    const ordinals = new Map(
      snapshot.levels.map(({ code, ordinal }) => [code, ordinal]),
    );
    const byLevel = await pages(userId, { sort: 'level' });
    expect(new Set(byLevel).size).toBe(size);
    const order = byLevel.map(
      (id) => ordinals.get(rank.get(id)!.level)! * 1e6 + rank.get(id)!.rank,
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(await pages(userId, { sort: 'reading' })).size).toBe(size);

    const deck = await getAllDeck(database, userId);
    expect(new Set(deck.cards.map(({ characterId }) => characterId)).size).toBe(
      size,
    );
    // One download starts a whole session, so it has to stay modest.
    expect(Buffer.byteLength(JSON.stringify(deck))).toBeLessThan(500_000);

    const started = performance.now();
    for (let run = 0; run < 5; run += 1)
      await listLibrary(database, userId, { sort: 'recent' });
    const average = (performance.now() - started) / 5;
    // Fresh tables have no statistics, which once made this query quadratic.
    expect(average).toBeLessThan(100);

    // Sending back the last row of a page must not repeat or skip the next one.
    const removed: string[] = [];
    const seen = await pages(userId, { sort: 'recent' }, async (page, rows) => {
      if (page > 1) return;
      const characterId = rows.at(-1)!;
      removed.push(characterId);
      await sendBackToLearn(database, userId, {
        operationId: v7(),
        characterId,
      });
    });
    expect(seen).toEqual([...ids].reverse());
    expect(await pages(userId, { sort: 'recent' })).toEqual(
      [...ids].reverse().filter((id) => !removed.includes(id)),
    );
  });

  it('combines milestone, level and tone-free pronunciation filters', async () => {
    const ids = reviewed.characters.map(({ id }) => id);
    const userId = await learner('filters', ids);
    const milestone = reviewed.milestones[0]!;
    const inMilestone = new Set(milestone.characterIds);
    const first = await listLibrary(database, userId, { sort: 'recent' });
    expect(first).toMatchObject({ learned: ids.length, total: ids.length });
    expect(first.filters.milestones).toContainEqual({
      id: milestone.id,
      goal: milestone.goal,
    });
    for (const { code } of first.filters.levels) {
      const expected = reviewed.characters
        .filter(({ id, level }) => level === code && inMilestone.has(id))
        .map(({ id }) => id);
      const found = await pages(userId, {
        sort: 'level',
        level: code,
        milestoneId: milestone.id,
      });
      expect([...found].sort()).toEqual([...expected].sort());
    }
    for (const reading of ['che', 'CHĒ', 'ㄔㄜ'])
      expect(
        await pages(userId, {
          sort: 'reading',
          reading,
          milestoneId: milestone.id,
        }),
      ).toContain('han-8eca');
    expect(await pages(userId, { sort: 'recent', reading: 'zzz' })).toEqual([]);
    expect(
      await pages(userId, { sort: 'recent', milestoneId: 'unknown' }),
    ).toEqual([]);
    const train = await listLibrary(database, userId, {
      sort: 'recent',
      reading: 'che',
    });
    const row = train.items.find(
      ({ characterId }) => characterId === 'han-8eca',
    )!;
    expect(row).not.toHaveProperty('gloss');
    expect(row.compounds.length).toBeLessThanOrEqual(3);
    for (const compound of row.compounds)
      expect(Object.keys(compound).sort()).toEqual([
        'id',
        'pinyin',
        'text',
        'zhuyin',
      ]);
  });

  it('sends a learned character back once and only for its owner', async () => {
    const ids = reviewed.characters.slice(0, 4).map(({ id }) => id);
    const [first, second] = ids as [string, string];
    const userId = await learner('sender', ids);
    const other = await learner('other', ids);
    const command = { operationId: v7(), characterId: first };
    const send = (input: object, auth = 'sender') =>
      call('library.sendBackToLearn', auth, input);
    expect((await send(command, '')).status).toBe(401);
    expect((await call('practice.getAllDeck', '')).status).toBe(401);
    expect((await send({ ...command, characterId: 'not valid' })).status).toBe(
      400,
    );
    const replies = await Promise.all([send(command), send(command)]);
    for (const reply of replies)
      expect(await reply.json()).toEqual({
        result: { data: { characterId: first } },
      });
    expect((await send({ ...command, characterId: second })).status).toBe(409);
    expect((await send({ ...command, operationId: v7() })).status).toBe(409);
    expect(
      (
        await db.pool.query(
          'select state, queue_priority from unwash.user_characters where user_id = $1 and character_id = $2',
          [userId, first],
        )
      ).rows,
    ).toEqual([{ state: 'queued', queue_priority: 1 }]);
    expect(
      (
        await db.pool.query(
          'select user_id, character_id, source from unwash.character_requeues where user_id = any($1)',
          [[userId, other]],
        )
      ).rows,
    ).toEqual([{ user_id: userId, character_id: first, source: 'library' }]);
    const list = await call(
      'library.listCharacters?' +
        new URLSearchParams({ input: JSON.stringify({ sort: 'recent' }) }),
      'sender',
    );
    expect(await list.json()).toMatchObject({
      result: { data: { learned: 3, total: 3 } },
    });
    expect((await getAllDeck(database, userId)).cards).toHaveLength(3);
    expect((await getAllDeck(database, other)).cards).toHaveLength(4);
  });

  it('handles an empty library and characters dropped from a newer release', async () => {
    const empty = await learner('empty', []);
    expect(
      await listLibrary(database, empty, { sort: 'recent' }),
    ).toMatchObject({ learned: 0, total: 0, items: [], nextCursor: null });
    expect((await getAllDeck(database, empty)).cards).toEqual([]);

    const dropped = snapshot.characters.at(-1)!.id;
    const userId = await learner('dropped', [dropped]);
    await publish(reviewed);
    await activate(reviewed);
    try {
      const { cards } = await getAllDeck(database, userId);
      expect(cards.map(({ characterId }) => characterId)).toEqual([dropped]);
    } finally {
      await activate(snapshot);
    }
  });
});
