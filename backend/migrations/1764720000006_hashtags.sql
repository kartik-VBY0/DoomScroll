-- Up Migration
CREATE TABLE IF NOT EXISTS hashtags (
  id BIGSERIAL PRIMARY KEY,
  tag citext NOT NULL UNIQUE,
  video_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT hashtags_tag_format CHECK (tag::text ~ '^[A-Za-z0-9_]{1,50}$')
);
CREATE INDEX IF NOT EXISTS idx_hashtags_tag_prefix ON hashtags ((lower(tag::text)) text_pattern_ops);

CREATE TABLE IF NOT EXISTS video_hashtags (
  video_id BIGINT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  hashtag_id BIGINT NOT NULL REFERENCES hashtags(id) ON DELETE CASCADE,
  PRIMARY KEY (video_id, hashtag_id)
);
CREATE INDEX IF NOT EXISTS idx_video_hashtags_tag ON video_hashtags (hashtag_id, video_id DESC);

CREATE OR REPLACE FUNCTION trg_video_hashtags_count() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE hashtags SET video_count = video_count + 1 WHERE id = NEW.hashtag_id;
  ELSE
    UPDATE hashtags SET video_count = GREATEST(video_count - 1, 0) WHERE id = OLD.hashtag_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_video_hashtags_count ON video_hashtags;
CREATE TRIGGER trg_video_hashtags_count AFTER INSERT OR DELETE ON video_hashtags
  FOR EACH ROW EXECUTE FUNCTION trg_video_hashtags_count();

-- Down Migration
DROP TRIGGER IF EXISTS trg_video_hashtags_count ON video_hashtags;
DROP FUNCTION IF EXISTS trg_video_hashtags_count();
DROP TABLE IF EXISTS video_hashtags;
DROP TABLE IF EXISTS hashtags;
