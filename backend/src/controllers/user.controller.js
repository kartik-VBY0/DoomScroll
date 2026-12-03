const asyncHandler = require("../utils/asyncHandler");
const userService = require("../services/user.service");
const videoService = require("../services/video.service");
const serialize = require("../services/serializers");

exports.getById = asyncHandler(async (req, res) => {
  res.json(await userService.getProfile({ id: req.params.userId, viewerId: req.userId }));
});

exports.getByUsername = asyncHandler(async (req, res) => {
  res.json(await userService.getProfile({ username: req.params.username, viewerId: req.userId }));
});

exports.listVideos = asyncHandler(async (req, res) => {
  res.json(await userService.listVideos({ userId: req.params.userId, viewerId: req.userId, ...req.validQuery }));
});

exports.listSaved = asyncHandler(async (req, res) => {
  res.json(await userService.listSaved({ userId: req.userId, ...req.validQuery }));
});

exports.updateMe = asyncHandler(async (req, res) => {
  res.json({ user: await userService.updateMe(req.userId, req.body) });
});

exports.setAvatar = asyncHandler(async (req, res) => {
  const user = await videoService.setAvatar({ userId: req.userId, publicId: req.body.publicId });
  res.json({ user: serialize.privateUser(user) });
});

exports.follow = asyncHandler(async (req, res) => {
  res.json(await userService.follow({ followerId: req.userId, followeeId: req.params.userId }));
});

exports.unfollow = asyncHandler(async (req, res) => {
  res.json(await userService.unfollow({ followerId: req.userId, followeeId: req.params.userId }));
});

exports.listFollowers = asyncHandler(async (req, res) => {
  res.json(await userService.listFollowers({ userId: req.params.userId, viewerId: req.userId, ...req.validQuery }));
});

exports.listFollowing = asyncHandler(async (req, res) => {
  res.json(await userService.listFollowing({ userId: req.params.userId, viewerId: req.userId, ...req.validQuery }));
});
