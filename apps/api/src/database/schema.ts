import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  boolean,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { v7 } from 'uuid';

const unwash = pgSchema('unwash');
const instant = (name: string) => timestamp(name, { withTimezone: true });

export const learningTimezoneChanges = unwash.table(
  'learning_timezone_changes',
  {
    userId: uuid('user_id').notNull(),
    id: uuid('id').notNull(),
    timezone: text('timezone').notNull(),
    savedAt: instant('saved_at').notNull(),
    effectiveAt: instant('effective_at').notNull(),
    priorDate: date('prior_date').notNull(),
    nextDate: date('next_date').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [users.id],
      name: 'learning_timezone_changes_user_id_fkey',
    }).onDelete('cascade'),
    unique('learning_timezone_changes_user_id_effective_at_key').on(
      t.userId,
      t.effectiveAt,
    ),
    check(
      'learning_timezone_changes_timezone_check',
      sql`length(${t.timezone}) between 1 and 100`,
    ),
    check(
      'learning_timezone_changes_check',
      sql`${t.effectiveAt} > ${t.savedAt}`,
    ),
    check(
      'learning_timezone_changes_check1',
      sql`${t.nextDate} > ${t.priorDate}`,
    ),
  ],
);

export const lessonInstances = unwash
  .table(
    'lesson_instances',
    {
      id: uuid('id').primaryKey(),
      userId: uuid('user_id').notNull(),
      localDate: date('local_date').notNull(),
      timezone: text('timezone').notNull(),
      trackId: uuid('track_id').notNull(),
      releaseId: uuid('release_id').notNull(),
      assignedAt: instant('assigned_at').notNull(),
      completedAt: instant('completed_at'),
      currentSection: text('current_section', {
        enum: ['warmup', 'learn', 'review', 'read'],
      }),
      checkpointRevision: uuid('checkpoint_revision'),
      readingSentenceIds: text('reading_sentence_ids').array(),
      milestoneOrder: text('milestone_order').array(),
    },
    (t) => [
      unique('lesson_instances_user_id_local_date_key').on(
        t.userId,
        t.localDate,
      ),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'lesson_instances_user_id_fkey',
      }).onDelete('cascade'),
      foreignKey({
        columns: [t.trackId, t.releaseId],
        foreignColumns: [curriculumReleases.trackId, curriculumReleases.id],
        name: 'lesson_instances_track_id_release_id_fkey',
      }),
      check(
        'lesson_instances_completed_at_check',
        sql`${t.completedAt} >= ${t.assignedAt}`,
      ),
      check(
        'lesson_instances_reading_sentence_ids_check',
        sql`cardinality(${t.readingSentenceIds}) <= 3`,
      ),
      check(
        'lesson_instances_checkpoint_check',
        sql`
      (${t.currentSection} is null and ${t.checkpointRevision} is null)
      or (${t.currentSection} is not null and ${t.currentSection} in ('warmup', 'learn', 'review', 'read')
        and uuid_extract_version(${t.checkpointRevision}) is not distinct from 7)
    `,
      ),
    ],
  )
  .enableRLS();

export const lessonItems = unwash
  .table(
    'lesson_items',
    {
      lessonId: uuid('lesson_id').notNull(),
      position: integer('position').notNull(),
      characterId: text('character_id').notNull(),
      replacesPosition: integer('replaces_position'),
    },
    (t) => [
      primaryKey({ columns: [t.lessonId, t.position] }),
      unique('lesson_items_lesson_id_character_id_key').on(
        t.lessonId,
        t.characterId,
      ),
      foreignKey({
        columns: [t.lessonId],
        foreignColumns: [lessonInstances.id],
        name: 'lesson_items_lesson_id_fkey',
      }).onDelete('cascade'),
      unique('lesson_items_replaces_once').on(t.lessonId, t.replacesPosition),
      foreignKey({
        columns: [t.lessonId, t.replacesPosition],
        foreignColumns: [t.lessonId, t.position],
        name: 'lesson_items_replaces_item_fkey',
      }),
      check(
        'lesson_items_position_check',
        sql`(${t.replacesPosition} is null and ${t.position} between 1 and 10)
          or (${t.replacesPosition} is not null and ${t.replacesPosition} < ${t.position})`,
      ),
    ],
  )
  .enableRLS();

export const milestoneCompletions = unwash
  .table(
    'user_milestone_completions',
    {
      userId: uuid('user_id').notNull(),
      milestoneId: text('milestone_id').notNull(),
      lessonId: uuid('lesson_id').notNull(),
      rank: smallint('rank').notNull(),
      completedAt: instant('completed_at').notNull().defaultNow(),
      presentedAt: instant('presented_at'),
    },
    (t) => [
      primaryKey({ columns: [t.userId, t.milestoneId] }),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'user_milestone_completions_user_id_fkey',
      }).onDelete('cascade'),
      foreignKey({
        columns: [t.lessonId],
        foreignColumns: [lessonInstances.id],
        name: 'user_milestone_completions_lesson_id_fkey',
      }).onDelete('cascade'),
      index('user_milestone_completions_lesson_idx').on(t.lessonId),
      check(
        'user_milestone_completions_rank_check',
        sql`${t.rank} between 1 and 100`,
      ),
      check(
        'user_milestone_completions_presented_at_check',
        sql`${t.presentedAt} >= ${t.completedAt}`,
      ),
    ],
  )
  .enableRLS();

export const userCharacters = unwash
  .table(
    'user_characters',
    {
      userId: uuid('user_id').notNull(),
      trackId: uuid('track_id').notNull(),
      characterId: text('character_id').notNull(),
      state: text('state', {
        enum: ['queued', 'assigned', 'learned'],
      }).notNull(),
      queuePriority: smallint('queue_priority').notNull(),
    },
    (t) => [
      primaryKey({ columns: [t.userId, t.trackId, t.characterId] }),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'user_characters_user_id_fkey',
      }).onDelete('cascade'),
      foreignKey({
        columns: [t.trackId],
        foreignColumns: [tracks.id],
        name: 'user_characters_track_id_fkey',
      }),
      check(
        'user_characters_state_check',
        sql`${t.state} in ('queued', 'assigned', 'learned')`,
      ),
      check(
        'user_characters_queue_priority_check',
        sql`${t.queuePriority} between 0 and 1`,
      ),
    ],
  )
  .enableRLS();

export const practiceAttempts = unwash
  .table(
    'practice_attempts',
    {
      userId: uuid('user_id').notNull(),
      passId: uuid('pass_id').notNull(),
      position: integer('position').notNull(),
      trackId: uuid('track_id').notNull(),
      characterId: text('character_id').notNull(),
      mode: text('mode', { enum: ['today'] }).notNull(),
      result: text('result', { enum: ['missed', 'got_it'] }).notNull(),
      occurredAt: instant('occurred_at').notNull().defaultNow(),
    },
    (t) => [
      primaryKey({ columns: [t.userId, t.passId, t.position] }),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'practice_attempts_user_id_fkey',
      }).onDelete('cascade'),
      foreignKey({
        columns: [t.trackId],
        foreignColumns: [tracks.id],
        name: 'practice_attempts_track_id_fkey',
      }),
      index('practice_attempts_recent_idx').on(
        t.userId,
        t.trackId,
        t.characterId,
        t.occurredAt.desc(),
      ),
      index('practice_attempts_expiry_idx').on(t.occurredAt),
      check('practice_attempts_position_check', sql`${t.position} >= 1`),
      check('practice_attempts_mode_check', sql`${t.mode} in ('today')`),
      check(
        'practice_attempts_result_check',
        sql`${t.result} in ('missed', 'got_it')`,
      ),
    ],
  )
  .enableRLS();

export const practiceDecisions = unwash
  .table(
    'practice_decisions',
    {
      userId: uuid('user_id').notNull(),
      passId: uuid('pass_id').notNull(),
      trackId: uuid('track_id').notNull(),
      characterId: text('character_id').notNull(),
      choice: text('choice', {
        enum: ['send_back', 'keep_practicing'],
      }).notNull(),
      occurredAt: instant('occurred_at').notNull().defaultNow(),
    },
    (t) => [
      primaryKey({ columns: [t.userId, t.passId] }),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'practice_decisions_user_id_fkey',
      }).onDelete('cascade'),
      foreignKey({
        columns: [t.trackId],
        foreignColumns: [tracks.id],
        name: 'practice_decisions_track_id_fkey',
      }),
      check(
        'practice_decisions_choice_check',
        sql`${t.choice} in ('send_back', 'keep_practicing')`,
      ),
      index('practice_decisions_expiry_idx').on(t.occurredAt),
    ],
  )
  .enableRLS();

export const characterRequeues = unwash
  .table(
    'character_requeues',
    {
      userId: uuid('user_id').notNull(),
      operationId: uuid('operation_id').notNull(),
      trackId: uuid('track_id').notNull(),
      characterId: text('character_id').notNull(),
      source: text('source', {
        enum: ['library', 'practice', 'sunday'],
      }).notNull(),
      occurredAt: instant('occurred_at').notNull().defaultNow(),
    },
    (t) => [
      primaryKey({ columns: [t.userId, t.operationId, t.characterId] }),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'character_requeues_user_id_fkey',
      }).onDelete('cascade'),
      foreignKey({
        columns: [t.trackId],
        foreignColumns: [tracks.id],
        name: 'character_requeues_track_id_fkey',
      }),
      check(
        'character_requeues_source_check',
        sql`${t.source} in ('library', 'practice', 'sunday')`,
      ),
    ],
  )
  .enableRLS();

export const weeklyReviews = unwash
  .table(
    'weekly_reviews',
    {
      userId: uuid('user_id').notNull(),
      weekStart: date('week_start').notNull(),
      timezone: text('timezone').notNull(),
      items: jsonb('items').notNull(),
    },
    (t) => [
      primaryKey({ columns: [t.userId, t.weekStart] }),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'weekly_reviews_user_id_fkey',
      }).onDelete('cascade'),
      check(
        'weekly_reviews_week_start_check',
        sql`extract(isodow from ${t.weekStart}) = 1`,
      ),
      check(
        'weekly_reviews_items_check',
        sql`jsonb_typeof(${t.items}) = 'array'`,
      ),
    ],
  )
  .enableRLS();

export const weeklyReports = unwash
  .table(
    'weekly_reports',
    {
      userId: uuid('user_id').notNull(),
      weekStart: date('week_start').notNull(),
      schemaVersion: smallint('schema_version').notNull(),
      report: jsonb('report').notNull(),
      savedAt: instant('saved_at').notNull().defaultNow(),
    },
    (t) => [
      primaryKey({ columns: [t.userId, t.weekStart] }),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'weekly_reports_user_id_fkey',
      }).onDelete('cascade'),
      check(
        'weekly_reports_week_start_check',
        sql`extract(isodow from ${t.weekStart}) = 1`,
      ),
      check(
        'weekly_reports_schema_version_check',
        sql`${t.schemaVersion} >= 1`,
      ),
      check(
        'weekly_reports_report_check',
        sql`jsonb_typeof(${t.report}) = 'object'`,
      ),
    ],
  )
  .enableRLS();

export const reminderSettings = unwash
  .table(
    'reminder_settings',
    {
      userId: uuid('user_id').primaryKey(),
      minuteOfDay: smallint('minute_of_day').notNull(),
      lastOpenedAt: instant('last_opened_at').notNull(),
      lastReminderDate: date('last_reminder_date'),
      skippedDate: date('skipped_date'),
    },
    (t) => [
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'reminder_settings_user_id_fkey',
      }).onDelete('cascade'),
      check(
        'reminder_settings_minute_of_day_check',
        sql`${t.minuteOfDay} between 0 and 1395 and ${t.minuteOfDay} % 15 = 0`,
      ),
    ],
  )
  .enableRLS();

export const pushSubscriptions = unwash
  .table(
    'push_subscriptions',
    {
      id: uuid('id').primaryKey(),
      userId: uuid('user_id').notNull(),
      endpoint: text('endpoint').notNull(),
      p256dh: text('p256dh').notNull(),
      auth: text('auth').notNull(),
      createdAt: instant('created_at').notNull().defaultNow(),
    },
    (t) => [
      unique('push_subscriptions_endpoint_key').on(t.endpoint),
      foreignKey({
        columns: [t.userId],
        foreignColumns: [users.id],
        name: 'push_subscriptions_user_id_fkey',
      }).onDelete('cascade'),
      index('push_subscriptions_user_idx').on(t.userId),
      check(
        'push_subscriptions_endpoint_check',
        sql`length(${t.endpoint}) between 1 and 2048`,
      ),
    ],
  )
  .enableRLS();

export const learningEvents = unwash
  .table(
    'learning_events',
    {
      id: bigint('id', { mode: 'bigint' })
        .primaryKey()
        .generatedAlwaysAsIdentity(),
      lessonId: uuid('lesson_id').notNull(),
      characterId: text('character_id'),
      kind: text('kind').notNull(),
      occurredAt: instant('occurred_at').notNull().defaultNow(),
      reason: text('reason'),
    },
    (t) => [
      unique('learning_events_scope_key')
        .on(t.lessonId, t.characterId, t.kind, t.reason)
        .nullsNotDistinct(),
      foreignKey({
        columns: [t.lessonId],
        foreignColumns: [lessonInstances.id],
        name: 'learning_events_lesson_id_fkey',
      }).onDelete('cascade'),
      check(
        'learning_events_kind_check',
        sql`${t.kind} in ('character_assigned', 'character_learned', 'marked_already_known', 'character_requeued', 'lesson_completed')`,
      ),
      check(
        'learning_events_character_check',
        sql`(${t.kind} = 'lesson_completed') = (${t.characterId} is null)`,
      ),
      check(
        'learning_events_reason_check',
        sql`${t.reason} is null or (${t.kind} = 'character_requeued' and ${t.reason} = 'context')`,
      ),
      index('learning_events_compaction_idx')
        .on(t.occurredAt)
        .where(sql`${t.kind} in ('character_assigned', 'lesson_completed')`),
    ],
  )
  .enableRLS();

export const lessonWarmups = unwash
  .table(
    'lesson_warmups',
    {
      lessonId: uuid('lesson_id').primaryKey(),
      items: jsonb('items').notNull(),
    },
    (t) => [
      foreignKey({
        columns: [t.lessonId],
        foreignColumns: [lessonInstances.id],
        name: 'lesson_warmups_lesson_id_fkey',
      }).onDelete('cascade'),
      check(
        'lesson_warmups_items_check',
        sql`jsonb_typeof(${t.items}) = 'array'`,
      ),
    ],
  )
  .enableRLS();
const productId = () =>
  uuid('id')
    .primaryKey()
    .$defaultFn(() => v7());
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

export const users = unwash
  .table(
    'users',
    {
      id: productId(),
      clerkUserId: text('clerk_user_id').notNull(),
      timezone: text('timezone'),
      locale: text('locale'),
      onboardingStatus: text('onboarding_status', {
        enum: ['not_started', 'in_progress', 'completed'],
      })
        .notNull()
        .default('not_started'),
      createdAt: instant('created_at').notNull().defaultNow(),
      updatedAt: instant('updated_at').notNull().defaultNow(),
      deletedAt: instant('deleted_at'),
      onboardingTrackId: uuid('onboarding_track_id'),
      preferenceRevision: uuid('preference_revision'),
      erasureComplete: boolean('erasure_complete').notNull().default(false),
    },
    (t) => [
      unique('users_clerk_user_id_key').on(t.clerkUserId),
      check(
        'users_clerk_user_id_check',
        sql`length(${t.clerkUserId}) between 1 and 255 and ${t.clerkUserId} !~ '[[:space:]]'`,
      ),
      check(
        'users_timezone_check',
        sql`length(${t.timezone}) between 1 and 100`,
      ),
      check('users_locale_check', sql`length(${t.locale}) between 1 and 35`),
      check(
        'users_onboarding_status_check',
        sql`${t.onboardingStatus} in ('not_started', 'in_progress', 'completed')`,
      ),
      check('users_updated_at_check', sql`${t.updatedAt} >= ${t.createdAt}`),
      check('users_deleted_at_check', sql`${t.deletedAt} >= ${t.createdAt}`),
      check(
        'users_erasure_marker_check',
        sql`not ${t.erasureComplete} or (
          ${t.deletedAt} is not null and ${t.createdAt} = ${t.deletedAt} and ${t.updatedAt} = ${t.deletedAt}
          and ${t.timezone} is null and ${t.locale} is null and ${t.onboardingTrackId} is null
          and ${t.preferenceRevision} is null and ${t.onboardingStatus} = 'not_started'
        )`,
      ),
      foreignKey({
        name: 'users_onboarding_track_fkey',
        columns: [t.onboardingTrackId],
        foreignColumns: [tracks.id],
      }).onDelete('restrict'),
    ],
  )
  .enableRLS();

export const tracks = unwash
  .table(
    'tracks',
    {
      id: productId(),
      code: text('code').notNull(),
      languageTag: text('language_tag').notNull(),
      createdAt: instant('created_at').notNull().defaultNow(),
    },
    (t) => [
      unique('tracks_code_key').on(t.code),
      unique('tracks_language_tag_key').on(t.languageTag),
      check(
        'tracks_code_check',
        sql`length(${t.code}) between 1 and 64 and ${t.code} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
      ),
      check(
        'tracks_language_tag_check',
        sql`length(${t.languageTag}) between 1 and 35`,
      ),
    ],
  )
  .enableRLS();

export const levels = unwash
  .table(
    'levels',
    {
      trackId: uuid('track_id').notNull(),
      ordinal: smallint('ordinal').notNull(),
      code: text('code').notNull(),
      label: text('label').notNull(),
      createdAt: instant('created_at').notNull().defaultNow(),
    },
    (t) => [
      primaryKey({ name: 'levels_pkey', columns: [t.trackId, t.ordinal] }),
      foreignKey({
        name: 'levels_track_id_fkey',
        columns: [t.trackId],
        foreignColumns: [tracks.id],
      }).onDelete('restrict'),
      unique('levels_track_code_key').on(t.trackId, t.code),
      check('levels_ordinal_check', sql`${t.ordinal} > 0`),
      check(
        'levels_code_check',
        sql`length(${t.code}) between 1 and 64 and ${t.code} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
      ),
      check('levels_label_check', sql`length(${t.label}) between 1 and 100`),
    ],
  )
  .enableRLS();

export const learningProfiles = unwash
  .table(
    'learning_profiles',
    {
      userId: uuid('user_id').primaryKey(),
      trackId: uuid('track_id').notNull(),
      pronunciationSystem: text('pronunciation_system', {
        enum: ['pinyin', 'zhuyin'],
      }).notNull(),
      startLevelOrdinal: smallint('start_level_ordinal'),
      targetLevelOrdinal: smallint('target_level_ordinal'),
      dailyBundleSize: smallint('daily_bundle_size'),
      placementAlgorithmVersion: text('placement_algorithm_version'),
      placementLockedAt: instant('placement_locked_at'),
      learningStartedAt: instant('learning_started_at'),
      createdAt: instant('created_at').notNull().defaultNow(),
      updatedAt: instant('updated_at').notNull().defaultNow(),
    },
    (t) => [
      foreignKey({
        name: 'learning_profiles_user_id_fkey',
        columns: [t.userId],
        foreignColumns: [users.id],
      }).onDelete('cascade'),
      foreignKey({
        name: 'learning_profiles_track_id_fkey',
        columns: [t.trackId],
        foreignColumns: [tracks.id],
      }).onDelete('restrict'),
      foreignKey({
        name: 'learning_profiles_start_level_fkey',
        columns: [t.trackId, t.startLevelOrdinal],
        foreignColumns: [levels.trackId, levels.ordinal],
      }).onDelete('restrict'),
      foreignKey({
        name: 'learning_profiles_target_level_fkey',
        columns: [t.trackId, t.targetLevelOrdinal],
        foreignColumns: [levels.trackId, levels.ordinal],
      }).onDelete('restrict'),
      index('learning_profiles_track_start_idx').on(
        t.trackId,
        t.startLevelOrdinal,
      ),
      index('learning_profiles_track_target_idx').on(
        t.trackId,
        t.targetLevelOrdinal,
      ),
      check(
        'learning_profiles_pronunciation_check',
        sql`${t.pronunciationSystem} in ('pinyin', 'zhuyin')`,
      ),
      check(
        'learning_profiles_pace_check',
        sql`${t.dailyBundleSize} between 5 and 10`,
      ),
      check(
        'learning_profiles_placement_version_check',
        sql`length(${t.placementAlgorithmVersion}) between 1 and 64`,
      ),
      check(
        'learning_profiles_placement_check',
        sql`(${t.startLevelOrdinal} is null) = (${t.placementAlgorithmVersion} is null)`,
      ),
      check(
        'learning_profiles_range_check',
        sql`${t.targetLevelOrdinal} is null or (${t.startLevelOrdinal} is not null and ${t.targetLevelOrdinal} >= ${t.startLevelOrdinal})`,
      ),
      check(
        'learning_profiles_lock_check',
        sql`${t.placementLockedAt} is null or ${t.startLevelOrdinal} is not null`,
      ),
      check(
        'learning_profiles_started_check',
        sql`${t.learningStartedAt} is null or (${t.placementLockedAt} is not null and ${t.placementLockedAt} <= ${t.learningStartedAt} and ${t.targetLevelOrdinal} is not null and ${t.dailyBundleSize} is not null)`,
      ),
      check(
        'learning_profiles_updated_at_check',
        sql`${t.updatedAt} >= ${t.createdAt}`,
      ),
    ],
  )
  .enableRLS();

export const curriculumReleases = unwash
  .table(
    'curriculum_releases',
    {
      id: productId(),
      trackId: uuid('track_id').notNull(),
      version: text('version').notNull(),
      publishedAt: instant('published_at').notNull().defaultNow(),
      snapshot: jsonb('snapshot').$type<Record<string, unknown>>(),
      contentHash: text('content_hash'),
      publicationEvidence: jsonb('publication_evidence').$type<
        Record<string, unknown>
      >(),
    },
    (t) => [
      foreignKey({
        name: 'curriculum_releases_track_id_fkey',
        columns: [t.trackId],
        foreignColumns: [tracks.id],
      }).onDelete('restrict'),
      unique('curriculum_releases_track_version_key').on(t.trackId, t.version),
      unique('curriculum_releases_track_id_id_key').on(t.trackId, t.id),
      index('curriculum_releases_track_publication_idx').on(
        t.trackId,
        t.publishedAt.desc(),
        t.id.desc(),
      ),
      check(
        'curriculum_releases_version_check',
        sql`${t.version} ~ '^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$'`,
      ),
      check(
        'curriculum_releases_snapshot_check',
        sql`(${t.snapshot} is null and ${t.contentHash} is null and ${t.publicationEvidence} is null) or (
          ${t.snapshot} is not null and ${t.contentHash} is not null and ${t.publicationEvidence} is not null
          and jsonb_typeof(${t.snapshot}) = 'object'
          and (${t.snapshot} #>> '{release,schemaVersion}' = '1') is true
          and (${t.snapshot} #>> '{release,releaseId}' = ${t.id}::text) is true
          and (${t.snapshot} #>> '{release,version}' = ${t.version}) is true
          and ${t.contentHash} ~ '^[0-9a-f]{64}$'
          and jsonb_typeof(${t.publicationEvidence}) = 'object'
          and (${t.publicationEvidence} ->> 'candidateHash' = ${t.contentHash}) is true
          and (${t.publicationEvidence} ->> 'reportHash' ~ '^[0-9a-f]{64}$') is true
          and (length(${t.publicationEvidence} ->> 'reviewer') > 0) is true
        )`,
      ),
    ],
  )
  .enableRLS();

export const activeCurriculumReleases = unwash
  .table(
    'active_curriculum_releases',
    {
      trackId: uuid('track_id').primaryKey(),
      releaseId: uuid('release_id').notNull(),
    },
    (t) => [
      foreignKey({
        name: 'active_curriculum_releases_release_fkey',
        columns: [t.trackId, t.releaseId],
        foreignColumns: [curriculumReleases.trackId, curriculumReleases.id],
      }).onDelete('restrict'),
    ],
  )
  .enableRLS();

export const diagnosisSessions = unwash
  .table(
    'diagnosis_sessions',
    {
      userId: uuid('user_id').notNull(),
      trackId: uuid('track_id').notNull(),
      releaseId: uuid('release_id').notNull(),
      contentVersion: text('content_version').notNull(),
      algorithmVersion: text('algorithm_version').notNull(),
      revision: uuid('revision').notNull(),
      answers: jsonb('answers')
        .$type<Record<string, string | number[]>>()
        .notNull(),
      recommendedLevel: smallint('recommended_level'),
      confirmedAt: instant('confirmed_at'),
    },
    (t) => [
      primaryKey({
        name: 'diagnosis_sessions_pkey',
        columns: [t.userId, t.trackId],
      }),
      foreignKey({
        name: 'diagnosis_sessions_user_fkey',
        columns: [t.userId],
        foreignColumns: [users.id],
      }).onDelete('cascade'),
      foreignKey({
        name: 'diagnosis_sessions_release_fkey',
        columns: [t.trackId, t.releaseId],
        foreignColumns: [curriculumReleases.trackId, curriculumReleases.id],
      }).onDelete('restrict'),
      foreignKey({
        name: 'diagnosis_sessions_level_fkey',
        columns: [t.trackId, t.recommendedLevel],
        foreignColumns: [levels.trackId, levels.ordinal],
      }).onDelete('restrict'),
      check(
        'diagnosis_sessions_versions_check',
        sql`length(${t.contentVersion}) between 1 and 64 and length(${t.algorithmVersion}) between 1 and 64`,
      ),
      check(
        'diagnosis_sessions_answers_check',
        sql`jsonb_typeof(${t.answers}) = 'object' and octet_length(${t.answers}::text) <= 2048`,
      ),
      check(
        'diagnosis_sessions_confirmation_check',
        sql`${t.confirmedAt} is null or ${t.recommendedLevel} is not null`,
      ),
    ],
  )
  .enableRLS();

export const learningPlans = unwash
  .table(
    'learning_plans',
    {
      userId: uuid('user_id').primaryKey(),
      trackId: uuid('track_id').notNull(),
      releaseId: uuid('release_id').notNull(),
      revision: uuid('revision').notNull(),
      rankingSaved: boolean('ranking_saved').notNull(),
    },
    (t) => [
      foreignKey({
        name: 'learning_plans_profile_fkey',
        columns: [t.userId],
        foreignColumns: [learningProfiles.userId],
      }).onDelete('cascade'),
      foreignKey({
        name: 'learning_plans_release_fkey',
        columns: [t.trackId, t.releaseId],
        foreignColumns: [curriculumReleases.trackId, curriculumReleases.id],
      }).onDelete('restrict'),
    ],
  )
  .enableRLS();

export const milestonePriorities = unwash
  .table(
    'user_milestone_priorities',
    {
      userId: uuid('user_id').notNull(),
      milestoneId: text('milestone_id').notNull(),
      rank: smallint('rank').notNull(),
    },
    (t) => [
      primaryKey({
        name: 'user_milestone_priorities_pkey',
        columns: [t.userId, t.milestoneId],
      }),
      foreignKey({
        name: 'user_milestone_priorities_plan_fkey',
        columns: [t.userId],
        foreignColumns: [learningPlans.userId],
      }).onDelete('cascade'),
      unique('user_milestone_priorities_rank_key').on(t.userId, t.rank),
      check(
        'user_milestone_priorities_rank_check',
        sql`${t.rank} between 1 and 100`,
      ),
      check(
        'user_milestone_priorities_id_check',
        sql`length(${t.milestoneId}) between 1 and 64 and ${t.milestoneId} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
      ),
    ],
  )
  .enableRLS();

export const operationIdempotency = unwash
  .table(
    'operation_idempotency',
    {
      userId: uuid('user_id').notNull(),
      operationId: uuid('operation_id').notNull(),
      operationName: text('operation_name').notNull(),
      inputHash: bytea('input_hash').notNull(),
      result: jsonb('result').$type<Record<string, unknown>>(),
      createdAt: instant('created_at').notNull().defaultNow(),
      expiresAt: instant('expires_at').notNull(),
    },
    (t) => [
      primaryKey({
        name: 'operation_idempotency_pkey',
        columns: [t.userId, t.operationId],
      }),
      foreignKey({
        name: 'operation_idempotency_user_id_fkey',
        columns: [t.userId],
        foreignColumns: [users.id],
      }).onDelete('cascade'),
      index('operation_idempotency_expiry_idx').on(
        t.expiresAt,
        t.userId,
        t.operationId,
      ),
      check(
        'operation_idempotency_name_check',
        sql`${t.operationName} ~ '^[a-z][a-z0-9_]*([.][a-z][a-z0-9_]*)*[.]v[1-9][0-9]*$' and length(${t.operationName}) <= 80`,
      ),
      check(
        'operation_idempotency_hash_check',
        sql`octet_length(${t.inputHash}) = 32`,
      ),
      check(
        'operation_idempotency_result_check',
        sql`jsonb_typeof(${t.result}) = 'object' and octet_length(${t.result}::text) <= 512`,
      ),
      check(
        'operation_idempotency_expiry_check',
        sql`uuid_extract_version(${t.operationId}) is not distinct from 7
      and ${t.expiresAt} = to_timestamp(('x' || substr(${t.operationId}::text, 1, 8) || substr(${t.operationId}::text, 10, 4))::bit(48)::bigint / 1000.0) + interval '48 hours'
      and ${t.expiresAt} > ${t.createdAt}`,
      ),
    ],
  )
  .enableRLS();
