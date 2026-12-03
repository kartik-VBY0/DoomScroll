-- Up Migration
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Normalise legacy usernames to [A-Za-z0-9._]{3,30} and make them unique
-- case-insensitively (oldest account keeps the name; others get an _<id> suffix).
-- The unique constraint is dropped during the rewrite and re-added on citext below.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_username_key;

WITH norm AS (
  SELECT id,
    CASE
      WHEN length(c) < 3 THEN c || '_' || id
      ELSE c
    END AS n
  FROM (
    SELECT id, left(regexp_replace(username, '[^A-Za-z0-9._]', '_', 'g'), 30) AS c FROM users
  ) s
),
ranked AS (
  SELECT id, n, row_number() OVER (PARTITION BY lower(n) ORDER BY id) AS rn FROM norm
)
UPDATE users u
SET username = CASE WHEN r.rn = 1 THEN r.n ELSE left(r.n, 29 - length(u.id::text)) || '_' || u.id END
FROM ranked r
WHERE r.id = u.id
  AND u.username IS DISTINCT FROM
      (CASE WHEN r.rn = 1 THEN r.n ELSE left(r.n, 29 - length(u.id::text)) || '_' || u.id END);

ALTER TABLE users ALTER COLUMN username TYPE citext;
ALTER TABLE users ADD CONSTRAINT users_username_key UNIQUE (username);
ALTER TABLE users ALTER COLUMN email TYPE citext;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_username_format;
ALTER TABLE users ADD CONSTRAINT users_username_format
  CHECK (username::text ~ '^[A-Za-z0-9._]{3,30}$');

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS display_name TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS follower_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS following_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS video_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_bio_length;
ALTER TABLE users ADD CONSTRAINT users_bio_length CHECK (bio IS NULL OR length(bio) <= 150);
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_display_name_length;
ALTER TABLE users ADD CONSTRAINT users_display_name_length
  CHECK (display_name IS NULL OR length(display_name) <= 50);

CREATE INDEX IF NOT EXISTS idx_users_username_trgm ON users USING gin ((username::text) gin_trgm_ops);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
DROP INDEX IF EXISTS idx_users_username_trgm;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_display_name_length;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_bio_length;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_username_format;
ALTER TABLE users
  DROP COLUMN IF EXISTS deleted_at,
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS video_count,
  DROP COLUMN IF EXISTS following_count,
  DROP COLUMN IF EXISTS follower_count,
  DROP COLUMN IF EXISTS email_verified,
  DROP COLUMN IF EXISTS bio,
  DROP COLUMN IF EXISTS display_name;
ALTER TABLE users ALTER COLUMN email TYPE TEXT;
ALTER TABLE users ALTER COLUMN username TYPE TEXT;
