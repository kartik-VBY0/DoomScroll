/**
 * View tracking. Views are the highest-volume write, so they never hit Postgres on the
 * request path: counters are aggregated (Redis hash, or an in-process map without
 * Redis) and flushed in one batched UPDATE by the background job.
 */
const { getRedis } = require("../config/redis");
const videoModel = require("../models/video.model");
const viewModel = require("../models/view.model");
const { logger } = require("../utils/logger");

const AGG_KEY = "views:agg";
const EVENTS_KEY = "views:events";
const SEEN_TTL_SEC = 7 * 24 * 3600;
const DEDUPE_SEC = 30 * 60;
const MAX_EVENTS_BUFFER = 200000;

const memAgg = new Map();
let memEvents = [];
const memSeen = new Map();

const seenKey = (userId) => `seen:${userId}`;

exports.getSeen = async (userId) => {
  const redis = getRedis();
  if (redis) return new Set(await redis.smembers(seenKey(userId)));
  return new Set(memSeen.get(String(userId)) || []);
};

/**
 * events: [{ videoId, watchMs, completed }]. A logged-in user's repeat view of the same
 * video within 30 minutes is not counted again.
 */
exports.record = async ({ userId, events }) => {
  const now = new Date().toISOString();
  const redis = getRedis();

  if (!redis) {
    for (const e of events) {
      const agg = memAgg.get(e.videoId) || { views: 0, completions: 0, watchMs: 0 };
      agg.views += 1;
      agg.completions += e.completed ? 1 : 0;
      agg.watchMs += e.watchMs;
      memAgg.set(e.videoId, agg);
      if (memEvents.length < MAX_EVENTS_BUFFER) memEvents.push({ ...e, userId, at: now });
      if (userId) {
        const set = memSeen.get(String(userId)) || new Set();
        set.add(e.videoId);
        memSeen.set(String(userId), set);
      }
    }
    return;
  }

  let counted = events;
  if (userId) {
    const dedupe = redis.pipeline();
    events.forEach((e) => dedupe.set(`view:dd:${userId}:${e.videoId}`, "1", "EX", DEDUPE_SEC, "NX"));
    const results = await dedupe.exec();
    counted = events.filter((_, i) => results[i]?.[1] === "OK");
  }

  const p = redis.pipeline();
  for (const e of counted) {
    p.hincrby(AGG_KEY, `${e.videoId}:v`, 1);
    if (e.completed) p.hincrby(AGG_KEY, `${e.videoId}:c`, 1);
    if (e.watchMs) p.hincrby(AGG_KEY, `${e.videoId}:w`, e.watchMs);
  }
  for (const e of events) p.rpush(EVENTS_KEY, JSON.stringify({ ...e, userId: userId || null, at: now }));
  p.ltrim(EVENTS_KEY, -MAX_EVENTS_BUFFER, -1);
  if (userId && events.length) {
    p.sadd(seenKey(userId), ...events.map((e) => e.videoId));
    p.expire(seenKey(userId), SEEN_TTL_SEC);
  }
  await p.exec();
};

/** Drains buffered counters and events into Postgres. Safe to run concurrently. */
exports.flush = async () => {
  const redis = getRedis();
  let aggEntries = [];
  let events = [];

  if (!redis) {
    aggEntries = [...memAgg.entries()].map(([videoId, a]) => ({ videoId, ...a }));
    memAgg.clear();
    events = memEvents;
    memEvents = [];
  } else {
    // Atomically move the live hash aside so new views keep accumulating.
    const tmpKey = `${AGG_KEY}:flush:${Date.now()}:${process.pid}`;
    const renamed = await redis.rename(AGG_KEY, tmpKey).then(() => true, () => false);
    if (renamed) {
      const raw = await redis.hgetall(tmpKey);
      await redis.del(tmpKey);
      const byVideo = new Map();
      for (const [field, value] of Object.entries(raw)) {
        const [videoId, kind] = field.split(":");
        const agg = byVideo.get(videoId) || { videoId, views: 0, completions: 0, watchMs: 0 };
        if (kind === "v") agg.views += Number(value);
        if (kind === "c") agg.completions += Number(value);
        if (kind === "w") agg.watchMs += Number(value);
        byVideo.set(videoId, agg);
      }
      aggEntries = [...byVideo.values()];
    }
    const rawEvents = (await redis.call("LPOP", EVENTS_KEY, "5000")) || [];
    events = rawEvents.map((s) => JSON.parse(s));
  }

  if (aggEntries.length) await videoModel.applyViewCounters(aggEntries);
  if (events.length) {
    try {
      await viewModel.insertEvents(events);
    } catch (err) {
      logger.warn({ err: err.message, count: events.length }, "Dropping view events batch");
    }
  }
  return { videos: aggEntries.length, events: events.length };
};
