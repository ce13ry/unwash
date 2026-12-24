SET LOCAL ROLE unwash_owner;

CREATE TABLE unwash.curriculum_releases (
  id uuid PRIMARY KEY NOT NULL,
  track_id uuid NOT NULL,
  version text NOT NULL,
  published_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT curriculum_releases_track_version_key UNIQUE(track_id,version),
  CONSTRAINT curriculum_releases_version_check CHECK (version ~ '^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$')
);

ALTER TABLE unwash.curriculum_releases ENABLE ROW LEVEL SECURITY;

CREATE TABLE unwash.learning_profiles (
  user_id uuid PRIMARY KEY NOT NULL,
  track_id uuid NOT NULL,
  pronunciation_system text NOT NULL,
  start_level_ordinal smallint,
  target_level_ordinal smallint,
  daily_bundle_size smallint,
  placement_algorithm_version text,
  placement_locked_at timestamp with time zone,
  learning_started_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT learning_profiles_pronunciation_check CHECK (pronunciation_system in ('pinyin', 'zhuyin')),
  CONSTRAINT learning_profiles_pace_check CHECK (daily_bundle_size between 5 and 10),
  CONSTRAINT learning_profiles_placement_version_check CHECK (length(placement_algorithm_version) between 1 and 64),
  CONSTRAINT learning_profiles_placement_check CHECK ((start_level_ordinal is null) = (placement_algorithm_version is null)),
  CONSTRAINT learning_profiles_range_check CHECK (target_level_ordinal is null or (start_level_ordinal is not null and target_level_ordinal >= start_level_ordinal)),
  CONSTRAINT learning_profiles_lock_check CHECK (placement_locked_at is null or start_level_ordinal is not null),
  CONSTRAINT learning_profiles_started_check CHECK (learning_started_at is null or (placement_locked_at is not null and placement_locked_at <= learning_started_at and target_level_ordinal is not null and daily_bundle_size is not null)),
  CONSTRAINT learning_profiles_updated_at_check CHECK (updated_at >= created_at)
);

ALTER TABLE unwash.learning_profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE unwash.levels (
  track_id uuid NOT NULL,
  ordinal smallint NOT NULL,
  code text NOT NULL,
  label text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT levels_pkey PRIMARY KEY(track_id,ordinal),
  CONSTRAINT levels_track_code_key UNIQUE(track_id,code),
  CONSTRAINT levels_ordinal_check CHECK (ordinal > 0),
  CONSTRAINT levels_code_check CHECK (length(code) between 1 and 64 and code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT levels_label_check CHECK (length(label) between 1 and 100)
);

ALTER TABLE unwash.levels ENABLE ROW LEVEL SECURITY;

CREATE TABLE unwash.operation_idempotency (
  user_id uuid NOT NULL,
  operation_id uuid NOT NULL,
  operation_name text NOT NULL,
  input_hash bytea NOT NULL,
  result jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  CONSTRAINT operation_idempotency_pkey PRIMARY KEY(user_id,operation_id),
  CONSTRAINT operation_idempotency_name_check CHECK (operation_name ~ '^[a-z][a-z0-9_]*([.][a-z][a-z0-9_]*)*[.]v[1-9][0-9]*$' and length(operation_name) <= 80),
  CONSTRAINT operation_idempotency_hash_check CHECK (octet_length(input_hash) = 32),
  CONSTRAINT operation_idempotency_result_check CHECK (jsonb_typeof(result) = 'object' and octet_length(result::text) <= 512),
  CONSTRAINT operation_idempotency_expiry_check CHECK (uuid_extract_version(operation_id) is not distinct from 7
      and expires_at = to_timestamp(('x' || substr(operation_id::text, 1, 8) || substr(operation_id::text, 10, 4))::bit(48)::bigint / 1000.0) + interval '48 hours'
      and expires_at > created_at)
);

ALTER TABLE unwash.operation_idempotency ENABLE ROW LEVEL SECURITY;

CREATE TABLE unwash.tracks (
  id uuid PRIMARY KEY NOT NULL,
  code text NOT NULL,
  language_tag text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT tracks_code_key UNIQUE(code),
  CONSTRAINT tracks_language_tag_key UNIQUE(language_tag),
  CONSTRAINT tracks_code_check CHECK (length(code) between 1 and 64 and code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT tracks_language_tag_check CHECK (length(language_tag) between 1 and 35)
);

ALTER TABLE unwash.tracks ENABLE ROW LEVEL SECURITY;

CREATE TABLE unwash.users (
  id uuid PRIMARY KEY NOT NULL,
  clerk_user_id text NOT NULL,
  timezone text,
  locale text,
  onboarding_status text DEFAULT 'not_started' NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  deleted_at timestamp with time zone,
  CONSTRAINT users_clerk_user_id_key UNIQUE(clerk_user_id),
  CONSTRAINT users_clerk_user_id_check CHECK (length(clerk_user_id) between 1 and 255 and clerk_user_id !~ '[[:space:]]'),
  CONSTRAINT users_timezone_check CHECK (length(timezone) between 1 and 100),
  CONSTRAINT users_locale_check CHECK (length(locale) between 1 and 35),
  CONSTRAINT users_onboarding_status_check CHECK (onboarding_status in ('not_started', 'in_progress', 'completed')),
  CONSTRAINT users_updated_at_check CHECK (updated_at >= created_at),
  CONSTRAINT users_deleted_at_check CHECK (deleted_at >= created_at)
);

ALTER TABLE unwash.users ENABLE ROW LEVEL SECURITY;

ALTER TABLE unwash.curriculum_releases ADD CONSTRAINT curriculum_releases_track_id_fkey FOREIGN KEY (track_id) REFERENCES unwash.tracks(id) ON DELETE restrict ON UPDATE no action;

ALTER TABLE unwash.learning_profiles ADD CONSTRAINT learning_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES unwash.users(id) ON DELETE cascade ON UPDATE no action;

ALTER TABLE unwash.learning_profiles ADD CONSTRAINT learning_profiles_track_id_fkey FOREIGN KEY (track_id) REFERENCES unwash.tracks(id) ON DELETE restrict ON UPDATE no action;

ALTER TABLE unwash.learning_profiles ADD CONSTRAINT learning_profiles_start_level_fkey FOREIGN KEY (track_id,start_level_ordinal) REFERENCES unwash.levels(track_id,ordinal) ON DELETE restrict ON UPDATE no action;

ALTER TABLE unwash.learning_profiles ADD CONSTRAINT learning_profiles_target_level_fkey FOREIGN KEY (track_id,target_level_ordinal) REFERENCES unwash.levels(track_id,ordinal) ON DELETE restrict ON UPDATE no action;

ALTER TABLE unwash.levels ADD CONSTRAINT levels_track_id_fkey FOREIGN KEY (track_id) REFERENCES unwash.tracks(id) ON DELETE restrict ON UPDATE no action;

ALTER TABLE unwash.operation_idempotency ADD CONSTRAINT operation_idempotency_user_id_fkey FOREIGN KEY (user_id) REFERENCES unwash.users(id) ON DELETE cascade ON UPDATE no action;

CREATE INDEX curriculum_releases_track_publication_idx ON unwash.curriculum_releases USING btree (track_id,published_at DESC NULLS LAST,id DESC NULLS LAST);

CREATE INDEX learning_profiles_track_start_idx ON unwash.learning_profiles USING btree (track_id,start_level_ordinal);

CREATE INDEX learning_profiles_track_target_idx ON unwash.learning_profiles USING btree (track_id,target_level_ordinal);

CREATE INDEX operation_idempotency_expiry_idx ON unwash.operation_idempotency USING btree (expires_at,user_id,operation_id);

CREATE FUNCTION unwash.reject_release_change() RETURNS trigger
LANGUAGE plpgsql
SET search_path TO pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'Published curriculum releases are immutable' USING ERRCODE = '23514';
END
$$;

CREATE TRIGGER curriculum_release_immutable
BEFORE UPDATE OR DELETE ON unwash.curriculum_releases
FOR EACH ROW EXECUTE FUNCTION unwash.reject_release_change();

CREATE FUNCTION unwash.require_operation_result() RETURNS trigger
LANGUAGE plpgsql
SET search_path TO pg_catalog
AS $$
BEGIN
  IF EXISTS (
    SELECT FROM unwash.operation_idempotency AS receipt
    WHERE receipt.user_id = NEW.user_id AND receipt.operation_id = NEW.operation_id
      AND receipt.result IS NULL
  ) THEN
    RAISE EXCEPTION 'Operation receipt is missing a result' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END
$$;

CREATE CONSTRAINT TRIGGER operation_result_required
AFTER INSERT OR UPDATE ON unwash.operation_idempotency
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (NEW.result IS NULL)
EXECUTE FUNCTION unwash.require_operation_result();

GRANT USAGE ON SCHEMA unwash TO unwash_api;
GRANT SELECT ON unwash.tracks, unwash.levels, unwash.curriculum_releases TO unwash_api;
CREATE POLICY runtime_read_tracks ON unwash.tracks FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_read_levels ON unwash.levels FOR SELECT TO unwash_api USING (true);
CREATE POLICY runtime_read_releases ON unwash.curriculum_releases FOR SELECT TO unwash_api USING (true);
