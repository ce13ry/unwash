import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { findUser } from './accounts';

// Explicit fields keep credentials and retry/checkpoint metadata out of the file.
function exportSections(userId: string) {
  return {
    account: sql`
      select u.timezone, u.locale, u.onboarding_status, u.created_at, u.updated_at,
        t.code as draft_track
      from unwash.users u left join unwash.tracks t on t.id = u.onboarding_track_id
      where u.id = ${userId}
    `,
    learningProfile: sql`
      select t.code as track, p.pronunciation_system, p.start_level_ordinal,
        p.target_level_ordinal, p.daily_bundle_size, p.placement_algorithm_version,
        p.placement_locked_at, p.learning_started_at, p.created_at, p.updated_at
      from unwash.learning_profiles p join unwash.tracks t on t.id = p.track_id
      where p.user_id = ${userId}
    `,
    diagnosis: sql`
      select t.code as track, d.release_id, d.content_version, d.algorithm_version,
        d.answers, d.recommended_level, d.confirmed_at
      from unwash.diagnosis_sessions d join unwash.tracks t on t.id = d.track_id
      where d.user_id = ${userId} order by t.code
    `,
    learningPlan: sql`
      select t.code as track, p.release_id, p.ranking_saved
      from unwash.learning_plans p join unwash.tracks t on t.id = p.track_id
      where p.user_id = ${userId}
    `,
    milestonePriorities: sql`
      select milestone_id, rank from unwash.user_milestone_priorities
      where user_id = ${userId} order by rank
    `,
    timezoneChanges: sql`
      select timezone, saved_at, effective_at, prior_date, next_date
      from unwash.learning_timezone_changes where user_id = ${userId}
      order by effective_at
    `,
    characters: sql`
      select t.code as track, c.character_id, c.state, c.queue_priority
      from unwash.user_characters c join unwash.tracks t on t.id = c.track_id
      where c.user_id = ${userId} order by t.code, c.character_id
    `,
    lessons: sql`
      select l.id, l.local_date, l.timezone, t.code as track, l.release_id,
        l.assigned_at, l.completed_at, l.current_section, l.reading_sentence_ids,
        l.milestone_order
      from unwash.lesson_instances l join unwash.tracks t on t.id = l.track_id
      where l.user_id = ${userId} order by l.local_date
    `,
    lessonItems: sql`
      select i.lesson_id, i.position, i.character_id, i.replaces_position
      from unwash.lesson_items i join unwash.lesson_instances l on l.id = i.lesson_id
      where l.user_id = ${userId} order by l.local_date, i.position
    `,
    lessonEvents: sql`
      select e.lesson_id, e.character_id, e.kind, e.reason, e.occurred_at
      from unwash.learning_events e join unwash.lesson_instances l on l.id = e.lesson_id
      where l.user_id = ${userId} order by e.id
    `,
    lessonWarmups: sql`
      select w.lesson_id, w.items
      from unwash.lesson_warmups w join unwash.lesson_instances l on l.id = w.lesson_id
      where l.user_id = ${userId} order by l.local_date
    `,
    milestoneCompletions: sql`
      select milestone_id, lesson_id, rank, completed_at, presented_at
      from unwash.user_milestone_completions where user_id = ${userId}
      order by completed_at, milestone_id
    `,
    practiceAttempts: sql`
      select t.code as track, a.pass_id, a.position, a.character_id, a.result, a.occurred_at
      from unwash.practice_attempts a join unwash.tracks t on t.id = a.track_id
      where a.user_id = ${userId} order by a.occurred_at, a.pass_id, a.position
    `,
    practiceDecisions: sql`
      select t.code as track, d.pass_id, d.character_id, d.choice, d.occurred_at
      from unwash.practice_decisions d join unwash.tracks t on t.id = d.track_id
      where d.user_id = ${userId} order by d.occurred_at, d.pass_id
    `,
    characterRequeues: sql`
      select t.code as track, r.character_id, r.source, r.occurred_at
      from unwash.character_requeues r join unwash.tracks t on t.id = r.track_id
      where r.user_id = ${userId} order by r.occurred_at, r.operation_id, r.character_id
    `,
    // Push addresses and keys stay out because they work like credentials.
    reminderSettings: sql`
      select minute_of_day, last_opened_at, last_reminder_date, skipped_date,
        (select count(*)::int from unwash.push_subscriptions where user_id = ${userId}) as devices
      from unwash.reminder_settings where user_id = ${userId}
    `,
    weeklyReviews: sql`
      select week_start, timezone, items from unwash.weekly_reviews
      where user_id = ${userId} order by week_start
    `,
    weeklyReports: sql`
      select week_start, schema_version, report, saved_at from unwash.weekly_reports
      where user_id = ${userId} order by week_start
    `,
  };
}

export function openAccountExport(database: NodePgDatabase, subject: string) {
  return new Promise<ReadableStream<Uint8Array> | null>((resolve, reject) => {
    const stream = new TextEncoderStream();
    const writer = stream.writable.getWriter();
    const exportData = database.transaction(
      async (tx) => {
        const owner = await findUser(tx, subject);
        if (!owner || owner.deletedAt) {
          return false;
        }

        resolve(stream.readable);
        await writer.write(
          `{"schemaVersion":1,"exportedAt":${JSON.stringify(new Date().toISOString())}`,
        );
        for (const [name, query] of Object.entries(exportSections(owner.id))) {
          await writer.write(`,\n${JSON.stringify(name)}:[`);
          await tx.execute(
            sql`declare account_export no scroll cursor for ${query}`,
          );
          let separator = '';
          for (;;) {
            const { rows } = await tx.execute(
              sql`fetch forward 128 from account_export`,
            );
            if (!rows.length) break;
            await writer.write(
              separator + rows.map((row) => JSON.stringify(row)).join(',\n'),
            );
            separator = ',\n';
          }
          await tx.execute(sql`close account_export`);
          await writer.write(']');
        }
        return true;
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    );
    void exportData
      .then(
        async (authorized) => {
          if (authorized) await writer.write('\n}\n');
          else resolve(null);
          await writer.close();
        },
        async (error: unknown) => {
          reject(error);
          await writer.abort(
            new Error('The account export could not be completed.'),
          );
        },
      )
      .catch(() => {
        // A canceled download rejects pending writes and rolls back the read transaction.
      });
  });
}
