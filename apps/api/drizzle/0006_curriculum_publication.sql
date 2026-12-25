DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'unwash_publisher') THEN
    CREATE ROLE unwash_publisher NOLOGIN NOINHERIT;
  END IF;
  IF EXISTS (
    SELECT FROM pg_roles AS role
    WHERE role.rolname = 'unwash_publisher'
      AND (role.rolcanlogin OR role.rolsuper OR role.rolinherit
        OR role.rolcreaterole OR role.rolcreatedb OR role.rolreplication
        OR role.rolbypassrls OR EXISTS (
          SELECT FROM pg_auth_members WHERE member = role.oid
        ))
  ) THEN
    RAISE EXCEPTION 'Unexpected curriculum publisher role privileges' USING ERRCODE = '42501';
  END IF;
END
$$;

SET LOCAL ROLE unwash_owner;

ALTER TABLE unwash.curriculum_releases
  ADD COLUMN snapshot jsonb,
  ADD COLUMN content_hash text,
  ADD COLUMN publication_evidence jsonb,
  ADD CONSTRAINT curriculum_releases_track_id_id_key UNIQUE (track_id, id),
  ADD CONSTRAINT curriculum_releases_snapshot_check CHECK (
    (snapshot IS NULL AND content_hash IS NULL AND publication_evidence IS NULL)
    OR (
      snapshot IS NOT NULL AND content_hash IS NOT NULL AND publication_evidence IS NOT NULL
      AND jsonb_typeof(snapshot) = 'object'
      AND (snapshot #>> '{release,schemaVersion}' = '1') IS TRUE
      AND (snapshot #>> '{release,releaseId}' = id::text) IS TRUE
      AND (snapshot #>> '{release,version}' = version) IS TRUE
      AND content_hash ~ '^[0-9a-f]{64}$'
      AND jsonb_typeof(publication_evidence) = 'object'
      AND (publication_evidence ->> 'candidateHash' = content_hash) IS TRUE
      AND (publication_evidence ->> 'reportHash' ~ '^[0-9a-f]{64}$') IS TRUE
      AND (length(publication_evidence ->> 'reviewer') > 0) IS TRUE
    )
  );

CREATE FUNCTION unwash.require_curriculum_snapshot() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.snapshot IS NULL THEN
    RAISE EXCEPTION 'New curriculum releases require a snapshot' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER curriculum_snapshot_required
BEFORE INSERT ON unwash.curriculum_releases
FOR EACH ROW EXECUTE FUNCTION unwash.require_curriculum_snapshot();

CREATE TABLE unwash.active_curriculum_releases (
  track_id uuid PRIMARY KEY NOT NULL,
  release_id uuid NOT NULL,
  CONSTRAINT active_curriculum_releases_release_fkey FOREIGN KEY (track_id, release_id)
    REFERENCES unwash.curriculum_releases(track_id, id) ON DELETE RESTRICT
);
ALTER TABLE unwash.active_curriculum_releases ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION unwash.require_eligible_active_release() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM unwash.curriculum_releases
    WHERE track_id = NEW.track_id AND id = NEW.release_id AND snapshot IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Active curriculum release must have content on the same track' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER active_curriculum_release_requires_content
BEFORE INSERT OR UPDATE ON unwash.active_curriculum_releases
FOR EACH ROW EXECUTE FUNCTION unwash.require_eligible_active_release();

REVOKE ALL ON unwash.active_curriculum_releases FROM PUBLIC;
REVOKE ALL ON FUNCTION unwash.require_curriculum_snapshot(), unwash.require_eligible_active_release() FROM PUBLIC;
DO $$
DECLARE
  public_role text;
BEGIN
  FOR public_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role') LOOP
    EXECUTE format('REVOKE ALL ON unwash.active_curriculum_releases FROM %I', public_role);
    EXECUTE format('REVOKE ALL ON FUNCTION unwash.require_curriculum_snapshot(), unwash.require_eligible_active_release() FROM %I', public_role);
  END LOOP;
END
$$;

GRANT USAGE ON SCHEMA unwash TO unwash_publisher;
GRANT SELECT, INSERT ON unwash.tracks, unwash.levels, unwash.curriculum_releases, unwash.active_curriculum_releases TO unwash_publisher;
GRANT UPDATE (release_id) ON unwash.active_curriculum_releases TO unwash_publisher;
CREATE POLICY publisher_read_tracks ON unwash.tracks FOR SELECT TO unwash_publisher USING (true);
CREATE POLICY publisher_insert_tracks ON unwash.tracks FOR INSERT TO unwash_publisher WITH CHECK (true);
CREATE POLICY publisher_read_levels ON unwash.levels FOR SELECT TO unwash_publisher USING (true);
CREATE POLICY publisher_insert_levels ON unwash.levels FOR INSERT TO unwash_publisher WITH CHECK (true);
CREATE POLICY publisher_read_releases ON unwash.curriculum_releases FOR SELECT TO unwash_publisher USING (true);
CREATE POLICY publisher_insert_releases ON unwash.curriculum_releases FOR INSERT TO unwash_publisher WITH CHECK (true);
CREATE POLICY publisher_read_pointer ON unwash.active_curriculum_releases FOR SELECT TO unwash_publisher USING (true);
CREATE POLICY publisher_insert_pointer ON unwash.active_curriculum_releases FOR INSERT TO unwash_publisher WITH CHECK (true);
CREATE POLICY publisher_update_pointer ON unwash.active_curriculum_releases FOR UPDATE TO unwash_publisher USING (true) WITH CHECK (true);

GRANT SELECT ON unwash.active_curriculum_releases TO unwash_api;
CREATE POLICY runtime_read_pointer ON unwash.active_curriculum_releases FOR SELECT TO unwash_api USING (true);

