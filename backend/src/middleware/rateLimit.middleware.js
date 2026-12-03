const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { RedisStore } = require("rate-limit-redis");
const { getRedis } = require("../config/redis");

function makeStore(prefix) {
  const redis = getRedis();
  if (!redis) return undefined; // per-process memory store
  return new RedisStore({
    prefix: `rl:${prefix}:`,
    sendCommand: (command, ...args) => redis.call(command, ...args),
  });
}

function limiter(name, { windowMs, limit, byUser = false }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store: makeStore(name),
    keyGenerator: (req) => (byUser && req.userId ? `u:${req.userId}` : ipKeyGenerator(req.ip)),
    message: { message: "Too many requests, please slow down.", code: "RATE_LIMITED" },
  });
}

const MIN = 60 * 1000;

module.exports = {
  globalLimiter: limiter("global", { windowMs: MIN, limit: 300 }),
  authLimiter: limiter("auth", { windowMs: 15 * MIN, limit: 30 }),
  writeLimiter: limiter("write", { windowMs: MIN, limit: 60, byUser: true }),
  commentLimiter: limiter("comment", { windowMs: MIN, limit: 15, byUser: true }),
  uploadLimiter: limiter("upload", { windowMs: 60 * MIN, limit: 40, byUser: true }),
  viewLimiter: limiter("views", { windowMs: MIN, limit: 120, byUser: true }),
};
