SET LOCAL ROLE unwash_owner;

CREATE FUNCTION unwash.protect_started_placement() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF OLD.learning_started_at IS NOT NULL AND (
    NEW.track_id IS DISTINCT FROM OLD.track_id
    OR NEW.start_level_ordinal IS DISTINCT FROM OLD.start_level_ordinal
    OR NEW.placement_algorithm_version IS DISTINCT FROM OLD.placement_algorithm_version
    OR NEW.placement_locked_at IS DISTINCT FROM OLD.placement_locked_at
    OR NEW.learning_started_at IS DISTINCT FROM OLD.learning_started_at
  ) THEN
    RAISE EXCEPTION 'Started learning placement is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_started_placement
BEFORE UPDATE ON unwash.learning_profiles
FOR EACH ROW EXECUTE FUNCTION unwash.protect_started_placement();

GRANT UPDATE (placement_locked_at, learning_started_at) ON unwash.learning_profiles TO unwash_api;
