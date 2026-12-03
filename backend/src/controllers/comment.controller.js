const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const commentModel = require("../models/comment.model");
const videoModel = require("../models/video.model");
const serialize = require("../services/serializers");
const { decodeCursor, paginate } = require("../utils/cursor");

exports.list = asyncHandler(async (req, res) => {
  const { cursor, limit } = req.validQuery;
  const rows = await commentModel.listTopLevel({ videoId: req.params.videoId, cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit);
  res.json({ items: page.items.map(serialize.comment), nextCursor: page.nextCursor });
});

exports.listReplies = asyncHandler(async (req, res) => {
  const { cursor, limit } = req.validQuery;
  const rows = await commentModel.listReplies({ parentId: req.params.commentId, cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit);
  res.json({ items: page.items.map(serialize.comment), nextCursor: page.nextCursor });
});

exports.create = asyncHandler(async (req, res) => {
  const { videoId } = req.params;
  const { body, parentId } = req.body;

  if ((await videoModel.getOwner(videoId)) == null) throw AppError.notFound("Video not found");
  if (parentId) {
    const parent = await commentModel.getById(parentId);
    if (!parent || String(parent.video_id) !== String(videoId)) throw AppError.badRequest("Invalid parent comment");
    if (parent.parent_id) throw AppError.badRequest("Replies can only be one level deep");
  }

  const created = await commentModel.create({ videoId, userId: req.userId, body, parentId });
  res.status(201).json({ comment: serialize.comment(created) });
});

exports.remove = asyncHandler(async (req, res) => {
  const ok = await commentModel.softDelete({ commentId: req.params.commentId, userId: req.userId });
  if (!ok) {
    const existing = await commentModel.getById(req.params.commentId);
    throw existing ? AppError.forbidden() : AppError.notFound("Comment not found");
  }
  res.status(204).end();
});
