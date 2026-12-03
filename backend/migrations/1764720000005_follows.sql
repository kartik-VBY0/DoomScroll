-- Up Migration
CREATE TABLE IF NOT EXISTS follows (
  follower_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, followee_id),
  CONSTRAINT follows_not_self CHECK (follower_id <> followee_id)
);
-- PK covers "who do I follow"; this covers "who follows me".
CREATE INDEX IF NOT EXISTS idx_follows_followee_recent ON follows (followee_id, created_at DESC, follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_follower_recent ON follows (follower_id, created_at DESC, followee_id);

CREATE OR REPLACE FUNCTION trg_follows_count() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE users SET following_count = following_count + 1 WHERE id = NEW.follower_id;
    UPDATE users SET follower_count = follower_count + 1 WHERE id = NEW.followee_id;
  ELSE
    UPDATE users SET following_count = GREATEST(following_count - 1, 0) WHERE id = OLD.follower_id;
    UPDATE users SET follower_count = GREATEST(follower_count - 1, 0) WHERE id = OLD.followee_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_follows_count ON follows;
CREATE TRIGGER trg_follows_count AFTER INSERT OR DELETE ON follows
  FOR EACH ROW EXECUTE FUNCTION trg_follows_count();

-- Down Migration
DROP TRIGGER IF EXISTS trg_follows_count ON follows;
DROP FUNCTION IF EXISTS trg_follows_count();
DROP TABLE IF EXISTS follows;
