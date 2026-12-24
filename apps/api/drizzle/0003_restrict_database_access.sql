-- The legacy defaults belong to postgres, the creator of objects in S01.
DO $legacy$
DECLARE
  public_role text;
BEGIN
  FOR public_role IN
    SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', public_role);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ROUTINES FROM %I', public_role);
  END LOOP;
END
$legacy$;

SET LOCAL ROLE unwash_owner;

-- Global defaults, including PostgreSQL's PUBLIC EXECUTE on new routines,
-- must be removed globally for this application-only creator.
DO $application$
DECLARE
  grantee text;
BEGIN
  FOR grantee IN
    SELECT 'PUBLIC' UNION ALL
    SELECT quote_ident(rolname) FROM pg_roles
    WHERE rolname IN ('anon', 'authenticated', 'service_role', 'unwash_api')
  LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA unwash FROM %s', grantee);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA unwash FROM %s', grantee);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA unwash FROM %s', grantee);
    EXECUTE format('REVOKE ALL ON ALL ROUTINES IN SCHEMA unwash FROM %s', grantee);
    EXECUTE format('ALTER DEFAULT PRIVILEGES REVOKE ALL ON TABLES FROM %s', grantee);
    EXECUTE format('ALTER DEFAULT PRIVILEGES REVOKE ALL ON SEQUENCES FROM %s', grantee);
    EXECUTE format('ALTER DEFAULT PRIVILEGES REVOKE ALL ON ROUTINES FROM %s', grantee);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA unwash REVOKE ALL ON TABLES FROM %s', grantee);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA unwash REVOKE ALL ON SEQUENCES FROM %s', grantee);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA unwash REVOKE ALL ON ROUTINES FROM %s', grantee);
  END LOOP;
END
$application$;
