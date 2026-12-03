const db = require("../config/db");

exports.follow = async (followerId, followeeId) => {
  const { rowCount } = await db.query(
    "INSERT INTO follows (follower_id, followee_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [followerId, followeeId]
  );
  return rowCount > 0;
};

exports.unfollow = async (followerId, followeeId) => {
  const { rowCount } = await db.query(
    "DELETE FROM follows WHERE follower_id = $1 AND followee_id = $2",
    [followerId, followeeId]
  );
  return rowCount > 0;
};

exports.followedIds = async (followerId, userIds) => {
  if (!followerId || !userIds.length) return new Set();
  const { rows } = await db.query(
    "SELECT followee_id FROM follows WHERE follower_id = $1 AND followee_id = ANY($2::bigint[])",
    [followerId, userIds]
  );
  return new Set(rows.map((r) => String(r.followee_id)));
};

const USER_COLS = `u.id, u.username, u.display_name, u.avatar_url, u.follower_count,
  to_char(f.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS followed_cursor_ts`;

exports.listFollowers = async ({ userId, cursor, limit }) => {
  const params = [userId, limit + 1];
  let where = "f.followee_id = $1 AND u.deleted_at IS NULL";
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where += " AND (f.created_at, f.follower_id) < ($3::timestamptz, $4::bigint)";
  }
  const { rows } = await db.query(
    `SELECT ${USER_COLS}, f.created_at AS followed_at
     FROM follows f JOIN users u ON u.id = f.follower_id
     WHERE ${where} ORDER BY f.created_at DESC, f.follower_id DESC LIMIT $2`,
    params
  );
  return rows;
};

exports.listFollowing = async ({ userId, cursor, limit }) => {
  const params = [userId, limit + 1];
  let where = "f.follower_id = $1 AND u.deleted_at IS NULL";
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where += " AND (f.created_at, f.followee_id) < ($3::timestamptz, $4::bigint)";
  }
  const { rows } = await db.query(
    `SELECT ${USER_COLS}, f.created_at AS followed_at
     FROM follows f JOIN users u ON u.id = f.followee_id
     WHERE ${where} ORDER BY f.created_at DESC, f.followee_id DESC LIMIT $2`,
    params
  );
  return rows;
};
