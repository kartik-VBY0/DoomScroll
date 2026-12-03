const env = require("./env");
const { logger } = require("../utils/logger");

let client = null;

function createClient(opts = {}) {
  const { Redis } = require("ioredis");
  const c = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: true, ...opts });
  c.on("error", (err) => logger.warn({ err: err.message }, "Redis error"));
  return c;
}

/** Shared Redis client, or null when REDIS_URL is not configured. */
function getRedis() {
  if (!env.REDIS_URL) return null;
  if (!client) client = createClient();
  return client;
}

async function closeRedis() {
  if (client) {
    await client.quit().catch(() => {});
    client = null;
  }
}

module.exports = { getRedis, createClient, closeRedis, isRedisEnabled: () => Boolean(env.REDIS_URL) };
