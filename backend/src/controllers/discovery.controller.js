const asyncHandler = require("../utils/asyncHandler");
const feedService = require("../services/feed.service");
const userService = require("../services/user.service");
const viewService = require("../services/view.service");

exports.forYou = asyncHandler(async (req, res) => {
  res.json(await feedService.forYou({ viewerId: req.userId, ...req.validQuery }));
});

exports.following = asyncHandler(async (req, res) => {
  res.json(await feedService.following({ viewerId: req.userId, ...req.validQuery }));
});

exports.search = asyncHandler(async (req, res) => {
  res.json(await userService.search({ ...req.validQuery, viewerId: req.userId }));
});

exports.hashtagVideos = asyncHandler(async (req, res) => {
  res.json(await userService.hashtagVideos({ tag: req.params.tag, viewerId: req.userId, ...req.validQuery }));
});

exports.recordViews = asyncHandler(async (req, res) => {
  await viewService.record({ userId: req.userId, events: req.body.events });
  res.status(202).json({ accepted: req.body.events.length });
});
