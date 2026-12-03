-- Up Migration
-- Raw view events (analytics / future ranking features). Written in batches by the
-- background job, never on the request path. Monthly partitions; the job creates
-- upcoming ones, the default partition catches anything else.
CREATE TABLE IF NOT EXISTS video_view_events (
  video_id BIGINT NOT NULL,
  user_id BIGINT,
  watch_ms INTEGER NOT NULL DEFAULT 0,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
) PARTITION BY RANGE (created_at);

CREATE TABLE IF NOT EXISTS video_view_events_default PARTITION OF video_view_events DEFAULT;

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
  END IF;
END;
$$ LANGUAGE plpgsql;

SELECT ensure_view_event_partition(date_trunc('month', NOW())::date);
SELECT ensure_view_event_partition((date_trunc('month', NOW()) + INTERVAL '1 month')::date);

-- Down Migration
DROP FUNCTION IF EXISTS ensure_view_event_partition(DATE);
DROP TABLE IF EXISTS video_view_events;
