/**
 * Background worker (run as a separate process when REDIS_URL is set):
 *   - periodic jobs: view counter flush, feed scoring, maintenance
 *   - BullMQ "media" queue: Cloudinary asset deletion with retries
 */
require("dotenv").config({ quiet: true });
const env = require("./config/env");
const db = require("./config/db");
const { createClient, closeRedis } = require("./config/redis");
const { logger } = require("./utils/logger");
const jobs = require("./jobs");
const media = require("./services/media.service");

if (!env.REDIS_URL) {
  logger.error("The worker needs REDIS_URL. Without Redis, the API server runs jobs itself.");
  process.exit(1);
}

const { Worker } = require("bullmq");

const mediaWorker = new Worker(
  "media",
  async (job) => {
    if (job.name === "delete-asset") return media.destroyAsset(job.data);
    throw new Error(`Unknown media job ${job.name}`);
  },
  { connection: createClient(), concurrency: 5 }
);
mediaWorker.on("failed", (job, err) => logger.warn({ jobId: job?.id, err: err.message }, "Media job failed"));

jobs.start();
logger.info("Worker started");

async function shutdown() {
  logger.info("Worker shutting down");
  await mediaWorker.close();
  await jobs.stop({ flush: true });
  await db.pool.end().catch(() => {});
  await closeRedis();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
