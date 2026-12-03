/**
 * Periodic background jobs. With Redis each run takes a short lock so several worker
 * (or API) instances never run the same job at once.
 */
const { getRedis } = require("../config/redis");
const { logger } = require("../utils/logger");
const videoModel = require("../models/video.model");
const viewModel = require("../models/view.model");
const sessionModel = require("../models/session.model");
const viewService = require("../services/view.service");
const cache = require("../services/cache.service");

const JOBS = [
  {
    name: "flush-views",
    everyMs: 30 * 1000,
    run: () => viewService.flush(),
  },
  {
    name: "score-feed",
    everyMs: 5 * 60 * 1000,
    runOnStart: true,
    run: async () => {
      const updated = await videoModel.recomputeScores();
      await cache.del(cache.keys.globalCandidates());
      return { updated };
    },
  },
  {
    name: "maintenance",
    everyMs: 6 * 60 * 60 * 1000,
    runOnStart: true,
    run: async () => {
      await viewModel.ensurePartitions();
      return { expiredSessions: await sessionModel.deleteExpired() };
    },
  },
];

const timers = [];

async function withLock(job, fn) {
  const redis = getRedis();
  if (!redis) return fn();
  const key = `lock:job:${job.name}`;
  const ttl = Math.max(Math.floor(job.everyMs * 0.9), 5000);
  const acquired = await redis.set(key, String(process.pid), "PX", ttl, "NX");
  if (!acquired) return null;
  return fn();
}

async function runJob(job) {
  const started = Date.now();
  try {
    const result = await withLock(job, job.run);
    if (result) logger.debug({ job: job.name, ms: Date.now() - started, result }, "Job finished");
  } catch (err) {
    logger.error({ err, job: job.name }, "Job failed");
  }
}

exports.start = () => {
  for (const job of JOBS) {
    if (job.runOnStart) setTimeout(() => runJob(job), 2000).unref();
    const t = setInterval(() => runJob(job), job.everyMs);
    t.unref();
    timers.push(t);
  }
  logger.info({ jobs: JOBS.map((j) => j.name) }, "Background jobs scheduled");
};

exports.stop = async ({ flush = true } = {}) => {
  timers.splice(0).forEach(clearInterval);
  if (flush) {
    await viewService.flush().catch((err) => logger.error({ err }, "Final view flush failed"));
  }
};

exports.runOnce = async (name) => {
  const job = JOBS.find((j) => j.name === name);
  if (!job) throw new Error(`Unknown job ${name}`);
  return job.run();
};
