const db = require("../config/db");

// Counters on videos are maintained by triggers (see migrations), so these are
// single idempotent statements: repeating a like/unlike is a no-op.

exports.like = async (videoId, userId) => {
  const { rowCount } = await db.query(
    "INSERT INTO likes (user_id, video_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [userId, videoId]
  );
  return rowCount > 0;
};

exports.unlike = async (videoId, userId) => {
  const { rowCount } = await db.query("DELETE FROM likes WHERE user_id = $1 AND video_id = $2", [userId, videoId]);
  return rowCount > 0;
};

/** Atomic toggle (legacy endpoint): unlike if present, otherwise like. */
exports.toggle = async (videoId, userId) => {
  const removed = await exports.unlike(videoId, userId);
  if (removed) return false;
  await exports.like(videoId, userId);
  return true;
};

exports.isLiked = async (videoId, userId) => {
  const { rows } = await db.query("SELECT 1 FROM likes WHERE user_id = $1 AND video_id = $2", [userId, videoId]);
  return rows.length > 0;
};

exports.likedVideoIds = async (userId, videoIds) => {
  if (!userId || !videoIds.length) return new Set();
  const { rows } = await db.query(
    "SELECT video_id FROM likes WHERE user_id = $1 AND video_id = ANY($2::bigint[])",
    [userId, videoIds]
  );
  return new Set(rows.map((r) => String(r.video_id)));
};
