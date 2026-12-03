const crypto = require("crypto");
const env = require("../config/env");
const db = require("../config/db");
const cloudinary = require("../config/cloudinary");
const AppError = require("../utils/AppError");
const videoModel = require("../models/video.model");
const likeModel = require("../models/like.model");
const saveModel = require("../models/save.model");
const followModel = require("../models/follow.model");
const hashtagModel = require("../models/hashtag.model");
const userModel = require("../models/user.model");
const serialize = require("./serializers");
const media = require("./media.service");
const cache = require("./cache.service");

const UPLOAD_KINDS = {
  video: { folder: () => env.CLOUDINARY_VIDEO_FOLDER, resourceType: "video" },
  avatar: { folder: () => env.CLOUDINARY_AVATAR_FOLDER, resourceType: "image" },
};

function ownedPrefix(kind, userId) {
  return `${UPLOAD_KINDS[kind].folder()}/u${userId}_`;
}

/**
 * Signed parameters for a direct browser → Cloudinary upload. The public id is chosen
 * by the server and embeds the user id, so a client can only register assets it uploaded.
 */
exports.createUploadSignature = ({ userId, kind }) => {
  const cfg = UPLOAD_KINDS[kind];
  const timestamp = Math.round(Date.now() / 1000);
  const publicIdName = `u${userId}_${crypto.randomBytes(8).toString("hex")}`;

  const params = { timestamp, folder: cfg.folder(), public_id: publicIdName };
  if (kind === "video") {
    params.eager = "sp_auto/m3u8";
    params.eager_async = true;
  } else {
    params.transformation = "c_fill,g_face,w_400,h_400";
  }

  const signature = cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET);
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${cfg.resourceType}/upload`,
    params: { ...params, api_key: env.CLOUDINARY_API_KEY, signature },
    publicId: `${cfg.folder()}/${publicIdName}`,
    maxBytes: kind === "video" ? env.MAX_VIDEO_BYTES : 5 * 1024 * 1024,
    maxDurationSec: kind === "video" ? env.MAX_VIDEO_DURATION_SEC : undefined,
  };
};

/** Fetches the uploaded asset from Cloudinary and checks ownership and limits. */
async function verifyAsset({ kind, publicId, userId }) {
  if (typeof publicId !== "string" || !publicId.startsWith(ownedPrefix(kind, userId))) {
    throw AppError.forbidden("This upload does not belong to you");
  }
  let asset;
  try {
    // media_metadata is required for Cloudinary to include a video's duration.
    asset = await cloudinary.api.resource(publicId, {
      resource_type: UPLOAD_KINDS[kind].resourceType,
      media_metadata: kind === "video",
    });
  } catch (err) {
    if (err?.error?.http_code === 404 || err?.http_code === 404) throw AppError.badRequest("Upload not found");
    throw err;
  }
  return asset;
}

exports.extractHashtags = (...texts) => {
  const tags = new Set();
  for (const text of texts) {
    if (!text) continue;
    for (const match of String(text).matchAll(/#([A-Za-z0-9_]{1,50})/g)) tags.add(match[1].toLowerCase());
  }
  return [...tags].slice(0, 30);
};

exports.publishVideo = async ({ userId, publicId, title, caption, tags = [] }) => {
  const asset = await verifyAsset({ kind: "video", publicId, userId });

  const durationSec = Number(asset.duration);
  // Fail closed: if the duration can't be read, don't publish.
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    media.deleteAsset({ publicId, resourceType: "video" });
    throw AppError.badRequest("Could not read this video's duration. Please try a different file.");
  }
  if (durationSec > env.MAX_VIDEO_DURATION_SEC + 0.5 || Number(asset.bytes) > env.MAX_VIDEO_BYTES) {
    media.deleteAsset({ publicId, resourceType: "video" });
    throw AppError.badRequest(
      `Reels must be at most ${env.MAX_VIDEO_DURATION_SEC}s and ${Math.round(env.MAX_VIDEO_BYTES / 1048576)}MB`
    );
  }

  const hashtags = [
    ...new Set([
      ...exports.extractHashtags(title, caption),
      ...tags.map((t) => String(t).replace(/^#/, "").toLowerCase()).filter((t) => /^[a-z0-9_]{1,50}$/.test(t)),
    ]),
  ].slice(0, 30);

  const videoId = await db.withTransaction(async (client) => {
    const created = await videoModel.create(client, {
      userId,
      publicId,
      videoUrl: asset.secure_url,
      hlsUrl: cloudinary.url(publicId, { resource_type: "video", streaming_profile: "auto", format: "m3u8" }),
      thumbUrl: cloudinary.url(publicId, {
        resource_type: "video",
        format: "jpg",
        transformation: [{ start_offset: "0", width: 540, crop: "scale" }],
      }),
      title: title || null,
      caption: caption || null,
      durationMs: Math.round(durationSec * 1000) || null,
      width: asset.width || null,
      height: asset.height || null,
    });
    await hashtagModel.attachToVideo(client, created.id, hashtags);
    return created.id;
  });

  await cache.del(cache.keys.userProfile(userId));
  const [video] = await exports.hydrate([String(videoId)], userId);
  return video;
};

exports.setAvatar = async ({ userId, publicId }) => {
  const asset = await verifyAsset({ kind: "avatar", publicId, userId });
  const avatarUrl = cloudinary.url(asset.public_id, {
    resource_type: "image",
    version: asset.version,
    transformation: [{ width: 400, height: 400, crop: "fill", gravity: "face" }, { fetch_format: "auto", quality: "auto" }],
  });
  const user = await userModel.updateProfile(userId, { avatarUrl });
  await cache.del(cache.keys.userProfile(userId));
  return user;
};

exports.deleteVideo = async ({ videoId, userId }) => {
  const deleted = await videoModel.softDelete({ videoId, userId });
  if (!deleted) {
    const owner = await videoModel.getOwner(videoId);
    if (owner == null) throw AppError.notFound("Video not found");
    throw AppError.forbidden();
  }
  if (deleted.cloudinary_public_id) {
    media.deleteAsset({ publicId: deleted.cloudinary_public_id, resourceType: "video" });
  }
  await cache.del(cache.keys.userProfile(userId));
};

/**
 * Adds viewer state (liked/saved/follows author) and hashtags to video rows using one
 * batched query per relation — never one query per video.
 */
exports.decorate = async (rows, viewerId) => {
  if (!rows.length) return [];
  const videoIds = rows.map((r) => String(r.id));
  const authorIds = [...new Set(rows.map((r) => String(r.user_id)))];
  const [liked, saved, followed, tags] = await Promise.all([
    likeModel.likedVideoIds(viewerId, videoIds),
    saveModel.savedVideoIds(viewerId, videoIds),
    followModel.followedIds(viewerId, authorIds),
    hashtagModel.tagsForVideos(videoIds),
  ]);
  return rows.map((r) => {
    const id = String(r.id);
    const authorId = String(r.user_id);
    return serialize.video(r, {
      tags: tags.get(id) || [],
      viewer: {
        liked: liked.has(id),
        saved: saved.has(id),
        followsAuthor: followed.has(authorId),
        isOwner: Boolean(viewerId) && String(viewerId) === authorId,
      },
    });
  });
};

/** Loads videos by id preserving the given order (skips deleted/unavailable). */
exports.hydrate = async (ids, viewerId) => {
  const rows = await videoModel.getByIds(ids);
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const ordered = ids.map((id) => byId.get(String(id))).filter(Boolean);
  return exports.decorate(ordered, viewerId);
};

exports.getVideo = async (videoId, viewerId) => {
  const row = await videoModel.getById(videoId);
  if (!row) throw AppError.notFound("Video not found");
  const [video] = await exports.decorate([row], viewerId);
  return video;
};
