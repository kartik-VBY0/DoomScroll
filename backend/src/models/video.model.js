const db = require("../config/db");

const VIDEO_SELECT = `
  SELECT v.id, v.user_id, v.title, v.caption, v.video_url, v.hls_url, v.thumb_url,
         v.duration_ms, v.width, v.height, v.status,
         v.like_count, v.comment_count, v.save_count, v.view_count, v.share_count,
         v.score, v.created_at,
         to_char(v.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_ts,
         u.username, u.display_name, u.avatar_url
  FROM videos v
  JOIN users u ON u.id = v.user_id
`;
const LIVE = "v.status = 'ready' AND v.deleted_at IS NULL";

exports.VIDEO_SELECT = VIDEO_SELECT;
exports.LIVE = LIVE;

exports.getById = async (id, { includeHidden = false } = {}) => {
  const { rows } = await db.query(
    `${VIDEO_SELECT} WHERE v.id = $1 ${includeHidden ? "AND v.deleted_at IS NULL" : `AND ${LIVE}`} LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

exports.getByIds = async (ids) => {
  if (!ids.length) return [];
  const { rows } = await db.query(`${VIDEO_SELECT} WHERE v.id = ANY($1::bigint[]) AND ${LIVE}`, [ids]);
  return rows;
};

/** Newest live videos, keyset-paginated. */
exports.listRecent = async ({ cursor, limit }) => {
  const params = [limit + 1];
  let where = LIVE;
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where += ` AND (v.created_at, v.id) < ($2::timestamptz, $3::bigint)`;
  }
  const { rows } = await db.query(`${VIDEO_SELECT} WHERE ${where} ORDER BY v.created_at DESC, v.id DESC LIMIT $1`, params);
  return rows;
};

exports.listByUser = async ({ userId, cursor, limit }) => {
  const params = [userId, limit + 1];
  let where = `v.user_id = $1 AND ${LIVE}`;
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where += ` AND (v.created_at, v.id) < ($3::timestamptz, $4::bigint)`;
  }
  const { rows } = await db.query(`${VIDEO_SELECT} WHERE ${where} ORDER BY v.created_at DESC, v.id DESC LIMIT $2`, params);
  return rows;
};

/**
 * Videos from accounts the viewer follows (fan-out on read). For each followed account
 * take its newest N videos from the (user_id, created_at, id) index, then merge: cost is
 * O(followees x page size) index probes instead of scanning/sorting all videos.
 */
exports.listFollowing = async ({ viewerId, cursor, limit }) => {
  const params = [viewerId, limit + 1];
  let cursorCond = "";
  if (cursor) {
    params.push(cursor.t, cursor.id);
    cursorCond = "AND (v.created_at, v.id) < ($3::timestamptz, $4::bigint)";
  }
  const { rows } = await db.query(
    `SELECT fv.*,
            to_char(fv.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_ts,
            u.username, u.display_name, u.avatar_url
     FROM follows f
     CROSS JOIN LATERAL (
       SELECT v.id, v.user_id, v.title, v.caption, v.video_url, v.hls_url, v.thumb_url,
              v.duration_ms, v.width, v.height, v.status,
              v.like_count, v.comment_count, v.save_count, v.view_count, v.share_count,
              v.score, v.created_at
       FROM videos v
       WHERE v.user_id = f.followee_id AND ${LIVE} ${cursorCond}
       ORDER BY v.created_at DESC, v.id DESC
       LIMIT $2
     ) fv
     JOIN users u ON u.id = fv.user_id
     WHERE f.follower_id = $1
     ORDER BY fv.created_at DESC, fv.id DESC
     LIMIT $2`,
    params
  );
  return rows;
};

exports.listByHashtag = async ({ tag, cursor, limit }) => {
  const params = [tag, limit + 1];
  let where = `vh.hashtag_id = (SELECT id FROM hashtags WHERE tag = $1) AND ${LIVE}`;
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where += ` AND (v.created_at, v.id) < ($3::timestamptz, $4::bigint)`;
  }
  const { rows } = await db.query(
    `${VIDEO_SELECT} JOIN video_hashtags vh ON vh.video_id = v.id
     WHERE ${where} ORDER BY v.created_at DESC, v.id DESC LIMIT $2`,
    params
  );
  return rows;
};

exports.listSavedByUser = async ({ userId, cursor, limit }) => {
  const params = [userId, limit + 1];
  let where = `s.user_id = $1 AND ${LIVE}`;
  if (cursor) {
    params.push(cursor.t, cursor.id);
    where += ` AND (s.created_at, s.video_id) < ($3::timestamptz, $4::bigint)`;
  }
  const { rows } = await db.query(
    `${VIDEO_SELECT.replace("v.score,", `v.score, to_char(s.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS saved_cursor_ts,`)}
     JOIN saves s ON s.video_id = v.id
     WHERE ${where} ORDER BY s.created_at DESC, s.video_id DESC LIMIT $2`,
    params
  );
  return rows;
};

/** Candidate ids for the ranked feed: top-scored recent videos. */
exports.listTopScoredIds = async ({ limit, maxAgeDays = 7 }) => {
  const { rows } = await db.query(
    `SELECT v.id, v.user_id FROM videos v
     WHERE ${LIVE} AND v.created_at > NOW() - make_interval(days => $2)
     ORDER BY v.score DESC, v.id DESC LIMIT $1`,
    [limit, maxAgeDays]
  );
  return rows;
};

/** Fresh low-exposure uploads, for exploration slots in the ranked feed. */
exports.listFreshIds = async ({ limit, maxViews = 200 }) => {
  const { rows } = await db.query(
    `SELECT v.id, v.user_id FROM videos v
     WHERE ${LIVE} AND v.created_at > NOW() - INTERVAL '3 days' AND v.view_count < $2
     ORDER BY v.created_at DESC, v.id DESC LIMIT $1`,
    [limit, maxViews]
  );
  return rows;
};

exports.listRecentFromFollowedIds = async ({ viewerId, limit }) => {
  const { rows } = await db.query(
    `SELECT v.id, v.user_id FROM videos v
     WHERE v.user_id IN (SELECT followee_id FROM follows WHERE follower_id = $1)
       AND ${LIVE} AND v.created_at > NOW() - INTERVAL '7 days'
     ORDER BY v.created_at DESC, v.id DESC LIMIT $2`,
    [viewerId, limit]
  );
  return rows;
};

exports.create = async (client, { userId, publicId, videoUrl, hlsUrl, thumbUrl, title, caption, durationMs, width, height }) => {
  const { rows } = await client.query(
    `INSERT INTO videos (user_id, cloudinary_public_id, video_url, hls_url, thumb_url, title, caption,
                         duration_ms, width, height, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'ready')
     RETURNING id`,
    [userId, publicId, videoUrl, hlsUrl, thumbUrl, title, caption, durationMs, width, height]
  );
  return rows[0];
};

exports.softDelete = async ({ videoId, userId }) => {
  const { rows } = await db.query(
    `UPDATE videos SET deleted_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id, cloudinary_public_id`,
    [videoId, userId]
  );
  return rows[0] || null;
};

exports.getOwner = async (videoId) => {
  const { rows } = await db.query("SELECT user_id FROM videos WHERE id = $1 AND deleted_at IS NULL", [videoId]);
  return rows[0]?.user_id ?? null;
};

const SCORE_SQL = `(like_count + 2 * comment_count + 3 * save_count + 2 * completion_count + 0.05 * view_count + 1)
  / power(EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600 + 2, 1.5)`;

/**
 * Recompute ranking scores for recent videos (background job). Works in small keyset
 * batches so no statement holds locks for long, and skips rows whose score moved less
 * than 2% to avoid rewriting (and bloating) rows for nothing.
 */
exports.recomputeScores = async ({ maxAgeDays = 7, batchSize = 2000 } = {}) => {
  let lastId = null;
  let updated = 0;
  for (;;) {
    const { rows } = await db.query(
      `SELECT id FROM videos
       WHERE status = 'ready' AND deleted_at IS NULL
         AND created_at > NOW() - make_interval(days => $1)
         AND ($2::bigint IS NULL OR id > $2)
       ORDER BY id LIMIT $3`,
      [maxAgeDays, lastId, batchSize]
    );
    if (!rows.length) break;
    lastId = rows[rows.length - 1].id;
    const res = await db.query(
      `UPDATE videos SET score = ${SCORE_SQL}
       WHERE id = ANY($1::bigint[])
         AND abs(score - ${SCORE_SQL}) > 0.02 * GREATEST(score, ${SCORE_SQL}, 1e-9)`,
      [rows.map((r) => r.id)]
    );
    updated += res.rowCount;
    if (rows.length < batchSize) break;
  }
  // Videos that aged out of the window drop out of the ranking (batched).
  for (;;) {
    const res = await db.query(
      `UPDATE videos SET score = 0 WHERE id IN (
         SELECT id FROM videos
         WHERE score <> 0 AND created_at <= NOW() - make_interval(days => $1)
         LIMIT $2)`,
      [maxAgeDays, batchSize]
    );
    if (res.rowCount < batchSize) break;
  }
  return updated;
};

/** Apply buffered view counters: entries = [{ videoId, views, completions, watchMs }]. */
exports.applyViewCounters = async (entries) => {
  if (!entries.length) return;
  await db.query(
    `UPDATE videos v SET
       view_count = v.view_count + d.views,
       completion_count = v.completion_count + d.completions,
       watch_ms_total = v.watch_ms_total + d.watch_ms
     FROM (SELECT * FROM unnest($1::bigint[], $2::bigint[], $3::bigint[], $4::bigint[])
           AS t(video_id, views, completions, watch_ms)) d
     WHERE v.id = d.video_id`,
    [
      entries.map((e) => e.videoId),
      entries.map((e) => e.views),
      entries.map((e) => e.completions),
      entries.map((e) => e.watchMs),
    ]
  );
};
