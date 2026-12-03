const db = require("../config/db");

/** Upserts tags and links them to a video, inside the caller's transaction. */
exports.attachToVideo = async (client, videoId, tags) => {
  if (!tags.length) return;
  await client.query(
    `WITH input AS (SELECT DISTINCT unnest($2::text[]) AS tag),
     upserted AS (
       INSERT INTO hashtags (tag) SELECT tag FROM input
       ON CONFLICT (tag) DO UPDATE SET tag = hashtags.tag
       RETURNING id
     )
     INSERT INTO video_hashtags (video_id, hashtag_id)
     SELECT $1, id FROM upserted
     ON CONFLICT DO NOTHING`,
    [videoId, tags]
  );
};

exports.tagsForVideos = async (videoIds) => {
  if (!videoIds.length) return new Map();
  const { rows } = await db.query(
    `SELECT vh.video_id, h.tag FROM video_hashtags vh JOIN hashtags h ON h.id = vh.hashtag_id
     WHERE vh.video_id = ANY($1::bigint[])`,
    [videoIds]
  );
  const map = new Map();
  for (const r of rows) {
    const key = String(r.video_id);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r.tag);
  }
  return map;
};

exports.findByTag = async (tag) => {
  const { rows } = await db.query("SELECT id, tag, video_count FROM hashtags WHERE tag = $1", [tag]);
  return rows[0] || null;
};

exports.searchPrefix = async (prefix, limit) => {
  const { rows } = await db.query(
    `SELECT tag, video_count FROM hashtags
     WHERE lower(tag::text) LIKE $1 || '%'
     ORDER BY video_count DESC LIMIT $2`,
    [prefix.toLowerCase(), limit]
  );
  return rows;
};
