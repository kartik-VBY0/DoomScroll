const db = require("../config/db");

const COMMENT_SELECT = `
  SELECT c.id, c.video_id, c.user_id, c.parent_id, c.body, c.reply_count, c.created_at,
         to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_ts,
         u.username, u.avatar_url
  FROM comments c
  JOIN users u ON u.id = c.user_id
`;

exports.listTopLevel = async ({ videoId, cursor, limit }) => {
  const params = [videoId, limit + 1];
  let where = "c.video_id = $1 AND c.parent_id IS NULL AND c.deleted_at IS NULL";
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where += " AND (c.created_at, c.id) < ($3::timestamptz, $4::bigint)";
  }
  const { rows } = await db.query(
    `${COMMENT_SELECT} WHERE ${where} ORDER BY c.created_at DESC, c.id DESC LIMIT $2`,
    params
  );
  return rows;
};

/** Replies, oldest first. */
exports.listReplies = async ({ parentId, cursor, limit }) => {
  const params = [parentId, limit + 1];
  let where = "c.parent_id = $1 AND c.deleted_at IS NULL";
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where += " AND (c.created_at, c.id) > ($3::timestamptz, $4::bigint)";
  }
  const { rows } = await db.query(
    `${COMMENT_SELECT} WHERE ${where} ORDER BY c.created_at ASC, c.id ASC LIMIT $2`,
    params
  );
  return rows;
};

exports.getById = async (id) => {
  const { rows } = await db.query(`${COMMENT_SELECT} WHERE c.id = $1 AND c.deleted_at IS NULL`, [id]);
  return rows[0] || null;
};

exports.create = async ({ videoId, userId, body, parentId = null }) => {
  const { rows } = await db.query(
    `WITH created AS (
       INSERT INTO comments (video_id, user_id, body, parent_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, video_id, user_id, parent_id, body, reply_count, created_at
     )
     SELECT created.*, u.username, u.avatar_url FROM created JOIN users u ON u.id = created.user_id`,
    [videoId, userId, body, parentId]
  );
  return rows[0];
};

/** Soft delete; allowed for the comment author or the video owner. */
exports.softDelete = async ({ commentId, userId }) => {
  const { rows } = await db.query(
    `UPDATE comments c SET deleted_at = NOW()
     FROM videos v
     WHERE c.id = $1 AND c.deleted_at IS NULL AND v.id = c.video_id
       AND (c.user_id = $2 OR v.user_id = $2)
     RETURNING c.id`,
    [commentId, userId]
  );
  return rows.length > 0;
};
