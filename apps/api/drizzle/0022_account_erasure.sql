SET LOCAL ROLE unwash_owner;

ALTER TABLE unwash.users
  ADD COLUMN erasure_complete boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT users_erasure_marker_check CHECK (
    NOT erasure_complete OR (
      deleted_at IS NOT NULL AND created_at = deleted_at AND updated_at = deleted_at
      AND timezone IS NULL AND locale IS NULL AND onboarding_track_id IS NULL
      AND preference_revision IS NULL AND onboarding_status = 'not_started'
    )
  );

ALTER POLICY runtime_insert_users ON unwash.users WITH CHECK (NOT erasure_complete);

-- Keep the unique identity marker across the cascade, in the same transaction.
-- The runtime has EXECUTE on this specific operation and no new DELETE grants.
CREATE FUNCTION unwash.purge_deleted_account(subject text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  blocked unwash.users%ROWTYPE;
BEGIN
  SELECT * INTO STRICT blocked FROM unwash.users
    WHERE clerk_user_id = subject FOR UPDATE;
  IF blocked.erasure_complete THEN
    RETURN;
  END IF;
  IF blocked.deleted_at IS NULL THEN
    RAISE EXCEPTION 'The account must be blocked before erasure';
  END IF;

  DELETE FROM unwash.users WHERE id = blocked.id;
  INSERT INTO unwash.users
    (id, clerk_user_id, created_at, updated_at, deleted_at, erasure_complete)
  VALUES
    (blocked.id, blocked.clerk_user_id, blocked.deleted_at, blocked.deleted_at, blocked.deleted_at, true);
END;
$$;

REVOKE ALL ON FUNCTION unwash.purge_deleted_account(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION unwash.purge_deleted_account(text) TO unwash_api;
