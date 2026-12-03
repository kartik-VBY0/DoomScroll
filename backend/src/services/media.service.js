/**
 * Media side effects that should not block requests. With Redis they go through a
 * BullMQ queue (retried by the worker); without it they run in the background in-process.
 */
const cloudinary = require("../config/cloudinary");
const { isRedisEnabled } = require("../config/redis");
const { logger } = require("../utils/logger");

let queue = null;
function getQueue() {
  if (!queue) {
    const { Queue } = require("bullmq");
    const { createClient } = require("../config/redis");
    queue = new Queue("media", { connection: createClient() });
  }
  return queue;
}

async function destroyAsset({ publicId, resourceType }) {
  const result = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, invalidate: true });
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary destroy failed: ${result.result}`);
  }
  return result;
}

exports.destroyAsset = destroyAsset;

/** Fire-and-forget delete of a Cloudinary asset. */
exports.deleteAsset = ({ publicId, resourceType = "video" }) => {
  if (!publicId) return;
  if (isRedisEnabled()) {
    getQueue()
      .add(
        "delete-asset",
        { publicId, resourceType },
        { attempts: 5, backoff: { type: "exponential", delay: 10000 }, removeOnComplete: 1000, removeOnFail: 5000 }
      )
      .catch((err) => logger.error({ err, publicId }, "Failed to enqueue media delete"));
    return;
  }
  setImmediate(() => {
    destroyAsset({ publicId, resourceType }).catch((err) =>
      logger.error({ err: err.message, publicId }, "Background media delete failed")
    );
  });
};

exports.closeQueue = async () => {
  if (queue) await queue.close().catch(() => {});
};
