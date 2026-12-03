-- Up Migration

-- likes: composite primary key, no surrogate id.
ALTER TABLE likes DROP CONSTRAINT IF EXISTS likes_pkey;
ALTER TABLE likes DROP COLUMN IF EXISTS id;
ALTER TABLE likes DROP CONSTRAINT IF EXISTS likes_user_id_video_id_key;
ALTER TABLE likes ADD PRIMARY KEY (user_id, video_id);
DROP INDEX IF EXISTS idx_likes_video_id;
CREATE INDEX IF NOT EXISTS idx_likes_video_recent ON likes (video_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_likes_user_recent ON likes (user_id, created_at DESC);

-- comments: replies, soft delete, length limit.
ALTER TABLE comments
  ADD COLUMN IF NOT EXISTS parent_id BIGINT REFERENCES comments(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS reply_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
DELETE FROM comments WHERE length(btrim(body)) = 0;
UPDATE comments SET body = left(body, 2200) WHERE length(body) > 2200;
ALTER TABLE comments DROP CONSTRAINT IF EXISTS comments_body_length;
ALTER TABLE comments ADD CONSTRAINT comments_body_length
  CHECK (length(body) BETWEEN 1 AND 2200);
DROP INDEX IF EXISTS idx_comments_video_id;
CREATE INDEX IF NOT EXISTS idx_comments_video_recent ON comments (video_id, created_at DESC, id DESC)
  WHERE parent_id IS NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments (parent_id, created_at, id)
  WHERE parent_id IS NOT NULL AND deleted_at IS NULL;

-- saves
CREATE TABLE IF NOT EXISTS saves (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id BIGINT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, video_id)
);
CREATE INDEX IF NOT EXISTS idx_saves_user_recent ON saves (user_id, created_at DESC, video_id DESC);

-- Counter triggers --------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_likes_count() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE videos SET like_count = like_count + 1 WHERE id = NEW.video_id;
  ELSE
    UPDATE videos SET like_count = GREATEST(like_count - 1, 0) WHERE id = OLD.video_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_likes_count ON likes;
CREATE TRIGGER trg_likes_count AFTER INSERT OR DELETE ON likes
  FOR EACH ROW EXECUTE FUNCTION trg_likes_count();

CREATE OR REPLACE FUNCTION trg_saves_count() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE videos SET save_count = save_count + 1 WHERE id = NEW.video_id;
  ELSE
    UPDATE videos SET save_count = GREATEST(save_count - 1, 0) WHERE id = OLD.video_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_saves_count ON saves;
CREATE TRIGGER trg_saves_count AFTER INSERT OR DELETE ON saves
  FOR EACH ROW EXECUTE FUNCTION trg_saves_count();

-- comment_count counts live comments (including replies); reply_count on the parent.
CREATE OR REPLACE FUNCTION trg_comments_count() RETURNS trigger AS $$
DECLARE
  old_live BOOLEAN := FALSE;
  new_live BOOLEAN := FALSE;
  delta INTEGER;
  r RECORD;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN old_live := OLD.deleted_at IS NULL; END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN new_live := NEW.deleted_at IS NULL; END IF;
  IF old_live = new_live THEN RETURN NULL; END IF;

  delta := CASE WHEN new_live THEN 1 ELSE -1 END;
  IF new_live THEN r := NEW; ELSE r := OLD; END IF;

  UPDATE videos SET comment_count = GREATEST(comment_count + delta, 0) WHERE id = r.video_id;
  IF r.parent_id IS NOT NULL THEN
    UPDATE comments SET reply_count = GREATEST(reply_count + delta, 0) WHERE id = r.parent_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_comments_count ON comments;
CREATE TRIGGER trg_comments_count AFTER INSERT OR UPDATE OF deleted_at OR DELETE ON comments
  FOR EACH ROW EXECUTE FUNCTION trg_comments_count();

-- Down Migration
DROP TRIGGER IF EXISTS trg_comments_count ON comments;
DROP FUNCTION IF EXISTS trg_comments_count();
DROP TRIGGER IF EXISTS trg_saves_count ON saves;
DROP FUNCTION IF EXISTS trg_saves_count();
DROP TRIGGER IF EXISTS trg_likes_count ON likes;
DROP FUNCTION IF EXISTS trg_likes_count();
DROP TABLE IF EXISTS saves;
DROP INDEX IF EXISTS idx_comments_parent;
DROP INDEX IF EXISTS idx_comments_video_recent;
CREATE INDEX IF NOT EXISTS idx_comments_video_id ON comments (video_id);
ALTER TABLE comments DROP CONSTRAINT IF EXISTS comments_body_length;
ALTER TABLE comments
  DROP COLUMN IF EXISTS deleted_at,
  DROP COLUMN IF EXISTS reply_count,
  DROP COLUMN IF EXISTS parent_id;
DROP INDEX IF EXISTS idx_likes_user_recent;
DROP INDEX IF EXISTS idx_likes_video_recent;
CREATE INDEX IF NOT EXISTS idx_likes_video_id ON likes (video_id);
ALTER TABLE likes DROP CONSTRAINT IF EXISTS likes_pkey;
ALTER TABLE likes ADD CONSTRAINT likes_user_id_video_id_key UNIQUE (user_id, video_id);
ALTER TABLE likes ADD COLUMN id BIGSERIAL PRIMARY KEY;
