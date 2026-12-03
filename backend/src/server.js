require("dotenv").config({ quiet: true });
const env = require("./config/env");
const app = require("./app");
const db = require("./config/db");
const { closeRedis, isRedisEnabled } = require("./config/redis");
const { logger } = require("./utils/logger");
const jobs = require("./jobs");
const media = require("./services/media.service");

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, redis: isRedisEnabled() }, "API server listening");
});
server.keepAliveTimeout = 65000; // longer than typical load balancer idle timeouts
server.headersTimeout = 66000;

// Without Redis there is no separate worker: run periodic jobs in this process.
const runJobsInProcess = !isRedisEnabled() || process.env.RUN_JOBS_IN_PROCESS === "true";
if (runJobsInProcess) jobs.start();

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Shutting down");
  const force = setTimeout(() => process.exit(1), 15000);
  force.unref();

  server.close(async () => {
    await jobs.stop({ flush: runJobsInProcess });
    await media.closeQueue();
    await db.pool.end().catch(() => {});
    await closeRedis();
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (err) => logger.error({ err }, "Unhandled promise rejection"));
