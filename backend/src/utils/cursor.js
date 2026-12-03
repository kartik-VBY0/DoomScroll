const AppError = require("./AppError");

/**
 * Opaque keyset cursor over (timestamp, id). timeField should be a text column with full
 * microsecond precision (see *_cursor_ts in the models): JS Dates only keep milliseconds,
 * which would skip rows created within the same millisecond.
 */
exports.encodeCursor = (row, timeField = "cursor_ts") => {
  if (!row) return null;
  const t = row[timeField] instanceof Date ? row[timeField].toISOString() : row[timeField];
  return Buffer.from(JSON.stringify({ t, id: String(row.id) })).toString("base64url");
};

exports.decodeCursor = (cursor) => {
  if (!cursor) return null;
  try {
    const { t, id } = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!t || !/^\d+$/.test(String(id)) || Number.isNaN(Date.parse(t))) throw new Error("bad");
    return { t, id: String(id) };
  } catch {
    throw new AppError(400, "Invalid cursor", "INVALID_CURSOR");
  }
};

/** Integer offset cursor (used by ranked feed snapshots). */
exports.encodeOffset = (n) => Buffer.from(JSON.stringify({ o: n })).toString("base64url");
exports.decodeOffset = (cursor) => {
  if (!cursor) return 0;
  try {
    const { o } = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!Number.isInteger(o) || o < 0) throw new Error("bad");
    return o;
  } catch {
    throw new AppError(400, "Invalid cursor", "INVALID_CURSOR");
  }
};

/** Takes limit+1 rows; returns { items, nextCursor }. */
exports.paginate = (rows, limit, timeField = "cursor_ts") => {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? exports.encodeCursor(items[items.length - 1], timeField) : null };
};
