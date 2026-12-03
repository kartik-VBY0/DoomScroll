const db = require("../config/db");

/** Batch-insert raw view events: events = [{ videoId, userId, watchMs, completed, at }]. */
exports.insertEvents = async (events) => {
  if (!events.length) return;
  await db.query(
    `INSERT INTO video_view_events (video_id, user_id, watch_ms, completed, created_at)
     SELECT * FROM unnest($1::bigint[], $2::bigint[], $3::int[], $4::bool[], $5::timestamptz[])`,
    [
      events.map((e) => e.videoId),
      events.map((e) => e.userId || null),
      events.map((e) => e.watchMs),
      events.map((e) => e.completed),
      events.map((e) => e.at),
    ]
  );
};

exports.ensurePartitions = async () => {
  await db.query("SELECT ensure_view_event_partition(date_trunc('month', NOW())::date)");
  await db.query("SELECT ensure_view_event_partition((date_trunc('month', NOW()) + INTERVAL '1 month')::date)");
};
