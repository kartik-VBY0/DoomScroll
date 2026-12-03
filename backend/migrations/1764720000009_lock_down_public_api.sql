-- Up Migration
-- This app talks to Postgres only from the backend (as the table owner, which bypasses
-- RLS). On Supabase every table in "public" is also exposed through the auto-generated
-- REST/GraphQL API to the "anon" and "authenticated" roles, whose key is public.
-- Lock that path down: RLS on with no policies (deny all) + revoke API role grants.
-- Safe on plain Postgres too: the role-specific parts are skipped when the roles are absent.

DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
    -- Tables/sequences/functions created later by the migration role start locked too.
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
  END IF;
END;
$$;

-- New monthly view-event partitions get RLS as well.
CREATE OR REPLACE FUNCTION ensure_view_event_partition(month_start DATE) RETURNS void AS $$
DECLARE
  part_name TEXT := 'video_view_events_' || to_char(month_start, 'YYYYMM');
BEGIN
  IF to_regclass(part_name) IS NULL THEN
    EXECUTE format(
      'CREATE TABLE %I PARTITION OF video_view_events FOR VALUES FROM (%L) TO (%L)',
      part_name, month_start, (month_start + INTERVAL '1 month')::date
    );
    EXECUTE format('CREATE INDEX %I ON %I USING brin (created_at)', part_name || '_brin', part_name);
    EXECUTE format('CREATE INDEX %I ON %I (video_id)', part_name || '_video', part_name);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', part_name);
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Down Migration
DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE public.%I DISABLE ROW LEVEL SECURITY', t.relname);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
  END IF;
END;
$$;
