/**
 * Feeds.
 *
 * Following: chronological fan-out-on-read over the (user_id, created_at, id) index.
 *
 * For You: on the first request a ranked "snapshot" of ~200 video ids is built and
 * stored (Redis, 30 min TTL), and the cursor walks through it. Candidates are:
 *   - globally top-scored recent videos (score recomputed by the background job),
 *   - recent uploads from followed accounts (~1 in 4 slots),
 *   - fresh low-view uploads for exploration (~1 in 10 slots),
 * minus videos the viewer has already watched and their own videos, without the same
 * creator twice in a row.
 */
const crypto = require("crypto");
const videoModel = require("../models/video.model");
const videoService = require("./video.service");
const viewService = require("./view.service");
const cache = require("./cache.service");
const { getRedis } = require("../config/redis");
const { decodeCursor, paginate } = require("../utils/cursor");
const AppError = require("../utils/AppError");

const SNAPSHOT_SIZE = 200;
const SNAPSHOT_TTL_SEC = 30 * 60;
const GLOBAL_CANDIDATES = 400;

const memorySnapshots = new Map();

async function saveSnapshot(id, ids) {
  const redis = getRedis();
  if (redis) {
    await redis.set(`feed:snap:${id}`, JSON.stringify(ids), "EX", SNAPSHOT_TTL_SEC);
    return;
  }
  if (memorySnapshots.size > 2000) memorySnapshots.delete(memorySnapshots.keys().next().value);
  memorySnapshots.set(id, { ids, expires: Date.now() + SNAPSHOT_TTL_SEC * 1000 });
}

async function loadSnapshot(id) {
  const redis = getRedis();
  if (redis) {
    const raw = await redis.get(`feed:snap:${id}`);
    return raw ? JSON.parse(raw) : null;
  }
  const hit = memorySnapshots.get(id);
  if (!hit || hit.expires < Date.now()) return null;
  return hit.ids;
}

function encodeSnapCursor(s, o) {
  return Buffer.from(JSON.stringify({ s, o })).toString("base64url");
}

function decodeSnapCursor(cursor) {
  if (!cursor) return null;
  try {
    const { s, o } = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (typeof s !== "string" || !/^[a-f0-9]{16,32}$/.test(s) || !Number.isInteger(o) || o < 0) throw new Error();
    return { s, o };
  } catch {
    throw new AppError(400, "Invalid cursor", "INVALID_CURSOR");
  }
}

/** Interleave candidate pools into one ranked list. */
function blend({ top, followed, fresh, exclude }) {
  const used = new Set(exclude);
  const take = (pool) => {
    while (pool.length) {
      const c = pool.shift();
      if (!used.has(c.id)) {
        used.add(c.id);
        return c;
      }
    }
    return null;
  };

  const out = [];
  let guard = 0;
  while (out.length < SNAPSHOT_SIZE && (top.length || followed.length || fresh.length) && guard < 5000) {
    guard += 1;
    const slot = out.length + 1;
    let pick = null;
    if (slot % 10 === 0) pick = take(fresh);
    if (!pick && slot % 4 === 0) pick = take(followed);
    if (!pick) pick = take(top) || take(followed) || take(fresh);
    if (!pick) break;
    out.push(pick);
  }

  // Avoid the same creator back-to-back where possible.
  for (let i = 1; i < out.length; i += 1) {
    if (out[i].userId === out[i - 1].userId) {
      const j = out.findIndex((c, k) => k > i && c.userId !== out[i - 1].userId);
      if (j > -1) [out[i], out[j]] = [out[j], out[i]];
    }
  }
  return out.map((c) => c.id);
}

const toCandidates = (rows) => rows.map((r) => ({ id: String(r.id), userId: String(r.user_id) }));

async function buildSnapshot(viewerId) {
  const top = await cache.wrap(cache.keys.globalCandidates(), 60, async () =>
    toCandidates(await videoModel.listTopScoredIds({ limit: GLOBAL_CANDIDATES }))
  );
  const [followedRows, freshRows, seen] = await Promise.all([
    viewerId ? videoModel.listRecentFromFollowedIds({ viewerId, limit: 80 }) : [],
    videoModel.listFreshIds({ limit: 40 }),
    viewerId ? viewService.getSeen(viewerId) : new Set(),
  ]);

  const own = (c) => viewerId && c.userId === String(viewerId);
  const pools = () => ({
    top: top.filter((c) => !own(c)),
    followed: toCandidates(followedRows),
    fresh: toCandidates(freshRows).filter((c) => !own(c)),
  });

  let ids = blend({ ...pools(), exclude: seen });
  // Everything already watched (small catalogue / heavy user): allow rewatching.
  if (ids.length < 10 && seen.size) ids = blend({ ...pools(), exclude: new Set() });
  // Nothing else to show (new site, or ranking hasn't run yet): fall back to the newest
  // videos, including the viewer's own so a fresh upload isn't met with an empty feed.
  if (!ids.length) {
    const recent = await videoModel.listRecent({ cursor: null, limit: SNAPSHOT_SIZE });
    ids = recent.map((r) => String(r.id));
  }
  return ids;
}

exports.forYou = async ({ viewerId, cursor, limit }) => {
  const parsed = decodeSnapCursor(cursor);
  let snapId = parsed?.s;
  let offset = parsed?.o || 0;
  let ids = snapId ? await loadSnapshot(snapId) : null;

  if (!ids) {
    // New session, or the snapshot expired: start a fresh one.
    ids = await buildSnapshot(viewerId);
    snapId = crypto.randomBytes(12).toString("hex");
    offset = 0;
    await saveSnapshot(snapId, ids);
  }

  const pageIds = ids.slice(offset, offset + limit);
  const items = await videoService.hydrate(pageIds, viewerId);
  const nextOffset = offset + pageIds.length;
  // At the end of a snapshot, hand out a cursor that triggers a new one.
  const nextCursor =
    nextOffset < ids.length
      ? encodeSnapCursor(snapId, nextOffset)
      : ids.length
        ? encodeSnapCursor(crypto.randomBytes(12).toString("hex"), 0)
        : null;
  return { items, nextCursor };
};

exports.following = async ({ viewerId, cursor, limit }) => {
  const rows = await videoModel.listFollowing({ viewerId, cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit);
  return { items: await videoService.decorate(page.items, viewerId), nextCursor: page.nextCursor };
};

exports.recent = async ({ viewerId, cursor, limit }) => {
  const rows = await videoModel.listRecent({ cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit);
  return { items: await videoService.decorate(page.items, viewerId), nextCursor: page.nextCursor };
};
