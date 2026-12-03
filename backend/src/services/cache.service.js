/**
 * Small cache facade: Redis when configured, otherwise an in-process TTL map
 * (fine for a single dev instance; not shared across instances).
 */
const { getRedis } = require("../config/redis");
const { logger } = require("../utils/logger");

const memory = new Map();
const MAX_MEMORY_KEYS = 5000;

function memGet(key) {
  const hit = memory.get(key);
  if (!hit) return undefined;
  if (hit.expires < Date.now()) {
    memory.delete(key);
    return undefined;
  }
  return hit.value;
}

function memSet(key, value, ttlSec) {
  if (memory.size >= MAX_MEMORY_KEYS) memory.delete(memory.keys().next().value);
  memory.set(key, { value, expires: Date.now() + ttlSec * 1000 });
}

exports.getJSON = async (key) => {
  const redis = getRedis();
  if (!redis) return memGet(key);
  try {
    const raw = await redis.get(key);
    return raw == null ? undefined : JSON.parse(raw);
  } catch (err) {
    logger.warn({ err: err.message, key }, "cache get failed");
    return undefined;
  }
};

exports.setJSON = async (key, value, ttlSec) => {
  const redis = getRedis();
  if (!redis) return memSet(key, value, ttlSec);
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSec);
  } catch (err) {
    logger.warn({ err: err.message, key }, "cache set failed");
  }
  return undefined;
};

exports.del = async (...keys) => {
  const redis = getRedis();
  if (!redis) {
    keys.forEach((k) => memory.delete(k));
    return;
  }
  try {
    if (keys.length) await redis.del(...keys);
  } catch (err) {
    logger.warn({ err: err.message }, "cache del failed");
  }
};

/** Cache-aside helper. */
exports.wrap = async (key, ttlSec, loader) => {
  const cached = await exports.getJSON(key);
  if (cached !== undefined) return cached;
  const value = await loader();
  if (value !== undefined && value !== null) await exports.setJSON(key, value, ttlSec);
  return value;
};

/** One-time values (OAuth exchange codes). Returns the value and deletes it atomically. */
exports.takeOnce = async (key) => {
  const redis = getRedis();
  if (!redis) {
    const value = memGet(key);
    memory.delete(key);
    return value;
  }
  const raw = await redis.call("GETDEL", key);
  return raw == null ? undefined : JSON.parse(raw);
};

exports.keys = {
  userProfile: (id) => `cache:user:${id}`,
  globalCandidates: () => "cache:feed:global",
};
