const asyncHandler = require("../utils/asyncHandler");
const videoService = require("../services/video.service");
const feedService = require("../services/feed.service");
const likeModel = require("../models/like.model");
const saveModel = require("../models/save.model");
const videoModel = require("../models/video.model");
const AppError = require("../utils/AppError");

async function assertVideoExists(videoId) {
  if ((await videoModel.getOwner(videoId)) == null) throw AppError.notFound("Video not found");
}

async function stats(videoId) {
  const row = await videoModel.getById(videoId, { includeHidden: true });
  return { likes: Number(row?.like_count || 0), saves: Number(row?.save_count || 0) };
}

exports.listRecent = asyncHandler(async (req, res) => {
  res.json(await feedService.recent({ viewerId: req.userId, ...req.validQuery }));
});

exports.getVideo = asyncHandler(async (req, res) => {
  res.json({ video: await videoService.getVideo(req.params.videoId, req.userId) });
});

exports.createUploadSignature = asyncHandler(async (req, res) => {
  res.json(videoService.createUploadSignature({ userId: req.userId, kind: req.body.kind }));
});

exports.publishVideo = asyncHandler(async (req, res) => {
  const video = await videoService.publishVideo({ userId: req.userId, ...req.body });
  res.status(201).json({ video });
});

exports.deleteVideo = asyncHandler(async (req, res) => {
  await videoService.deleteVideo({ videoId: req.params.videoId, userId: req.userId });
  res.status(204).end();
});

exports.like = asyncHandler(async (req, res) => {
  await assertVideoExists(req.params.videoId);
  await likeModel.like(req.params.videoId, req.userId);
  res.json({ liked: true, count: (await stats(req.params.videoId)).likes });
});

exports.unlike = asyncHandler(async (req, res) => {
  await likeModel.unlike(req.params.videoId, req.userId);
  res.json({ liked: false, count: (await stats(req.params.videoId)).likes });
});

exports.save = asyncHandler(async (req, res) => {
  await assertVideoExists(req.params.videoId);
  await saveModel.save(req.params.videoId, req.userId);
  res.json({ saved: true, count: (await stats(req.params.videoId)).saves });
});

exports.unsave = asyncHandler(async (req, res) => {
  await saveModel.unsave(req.params.videoId, req.userId);
  res.json({ saved: false, count: (await stats(req.params.videoId)).saves });
});
