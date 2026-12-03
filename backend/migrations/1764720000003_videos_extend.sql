-- Up Migration
ALTER TABLE videos
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS cloudinary_public_id TEXT,
  ADD COLUMN IF NOT EXISTS hls_url TEXT,
  ADD COLUMN IF NOT EXISTS duration_ms INTEGER,
  ADD COLUMN IF NOT EXISTS width INTEGER,
  ADD COLUMN IF NOT EXISTS height INTEGER,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ready',
  ADD COLUMN IF NOT EXISTS like_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comment_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS save_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS view_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS completion_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS watch_ms_total BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS share_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS score DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE videos DROP CONSTRAINT IF EXISTS videos_status_check;
ALTER TABLE videos ADD CONSTRAINT videos_status_check CHECK (status IN ('processing', 'ready', 'failed'));
UPDATE videos SET caption = left(caption, 2200) WHERE length(caption) > 2200;
ALTER TABLE videos DROP CONSTRAINT IF EXISTS videos_caption_length;
ALTER TABLE videos ADD CONSTRAINT videos_caption_length CHECK (caption IS NULL OR length(caption) <= 2200);
ALTER TABLE videos DROP CONSTRAINT IF EXISTS videos_title_length;
ALTER TABLE videos ADD CONSTRAINT videos_title_length CHECK (title IS NULL OR length(title) <= 100);

-- Backfill the Cloudinary public id from the stored URL:
-- https://res.cloudinary.com/<cloud>/video/upload/v123/folder/name.mp4 -> folder/name
UPDATE videos
SET cloudinary_public_id = regexp_replace(
  regexp_replace(video_url, '^.*/upload/(v[0-9]+/)?', ''),
  '\.[^/.]+$', ''
)
WHERE cloudinary_public_id IS NULL AND video_url LIKE '%/upload/%';

CREATE UNIQUE INDEX IF NOT EXISTS uq_videos_cloudinary_public_id ON videos (cloudinary_public_id);

-- Backfill counters.
UPDATE videos v SET
  like_count = COALESCE((SELECT COUNT(*) FROM likes l WHERE l.video_id = v.id), 0),
  comment_count = COALESCE((SELECT COUNT(*) FROM comments c WHERE c.video_id = v.id), 0);

UPDATE users u SET video_count = (SELECT COUNT(*) FROM videos v WHERE v.user_id = u.id);

DROP INDEX IF EXISTS idx_videos_created_at;
CREATE INDEX IF NOT EXISTS idx_videos_user_recent ON videos (user_id, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_videos_ready_recent ON videos (created_at DESC, id DESC)
  WHERE status = 'ready' AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_videos_ready_score ON videos (score DESC, id DESC)
  WHERE status = 'ready' AND deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_videos_updated_at ON videos;
CREATE TRIGGER trg_videos_updated_at BEFORE UPDATE ON videos
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- users.video_count follows live (ready, not deleted) videos.
CREATE OR REPLACE FUNCTION trg_videos_user_count() RETURNS trigger AS $$
DECLARE
  old_live BOOLEAN := FALSE;
  new_live BOOLEAN := FALSE;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    old_live := OLD.deleted_at IS NULL AND OLD.status = 'ready';
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    new_live := NEW.deleted_at IS NULL AND NEW.status = 'ready';
  END IF;

  IF old_live AND NOT new_live THEN
    UPDATE users SET video_count = GREATEST(video_count - 1, 0) WHERE id = OLD.user_id;
  ELSIF new_live AND NOT old_live THEN
    UPDATE users SET video_count = video_count + 1 WHERE id = NEW.user_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_videos_user_count ON videos;
CREATE TRIGGER trg_videos_user_count AFTER INSERT OR UPDATE OF status, deleted_at OR DELETE ON videos
  FOR EACH ROW EXECUTE FUNCTION trg_videos_user_count();

-- Down Migration
DROP TRIGGER IF EXISTS trg_videos_user_count ON videos;
DROP FUNCTION IF EXISTS trg_videos_user_count();
DROP TRIGGER IF EXISTS trg_videos_updated_at ON videos;
DROP INDEX IF EXISTS idx_videos_ready_score;
DROP INDEX IF EXISTS idx_videos_ready_recent;
DROP INDEX IF EXISTS idx_videos_user_recent;
DROP INDEX IF EXISTS uq_videos_cloudinary_public_id;
CREATE INDEX IF NOT EXISTS idx_videos_created_at ON videos (created_at DESC);
ALTER TABLE videos DROP CONSTRAINT IF EXISTS videos_title_length;
UPDATE videos SET caption = left(caption, 2200) WHERE length(caption) > 2200;
ALTER TABLE videos DROP CONSTRAINT IF EXISTS videos_caption_length;
ALTER TABLE videos DROP CONSTRAINT IF EXISTS videos_status_check;
ALTER TABLE videos
  DROP COLUMN IF EXISTS deleted_at,
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS score,
  DROP COLUMN IF EXISTS share_count,
  DROP COLUMN IF EXISTS watch_ms_total,
  DROP COLUMN IF EXISTS completion_count,
  DROP COLUMN IF EXISTS view_count,
  DROP COLUMN IF EXISTS save_count,
  DROP COLUMN IF EXISTS comment_count,
  DROP COLUMN IF EXISTS like_count,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS height,
  DROP COLUMN IF EXISTS width,
  DROP COLUMN IF EXISTS duration_ms,
  DROP COLUMN IF EXISTS hls_url,
  DROP COLUMN IF EXISTS cloudinary_public_id,
  DROP COLUMN IF EXISTS title;
