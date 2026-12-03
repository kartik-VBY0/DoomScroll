const db = require("../config/db");

exports.save = async (videoId, userId) => {
  const { rowCount } = await db.query(
    "INSERT INTO saves (user_id, video_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [userId, videoId]
  );
  return rowCount > 0;
};

exports.unsave = async (videoId, userId) => {
  const { rowCount } = await db.query("DELETE FROM saves WHERE user_id = $1 AND video_id = $2", [userId, videoId]);
  return rowCount > 0;
};

exports.savedVideoIds = async (userId, videoIds) => {
  if (!userId || !videoIds.length) return new Set();
  const { rows } = await db.query(
    "SELECT video_id FROM saves WHERE user_id = $1 AND video_id = ANY($2::bigint[])",
    [userId, videoIds]
  );
  return new Set(rows.map((r) => String(r.video_id)));
};
