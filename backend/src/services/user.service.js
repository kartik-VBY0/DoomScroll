const AppError = require("../utils/AppError");
const userModel = require("../models/user.model");
const videoModel = require("../models/video.model");
const followModel = require("../models/follow.model");
const hashtagModel = require("../models/hashtag.model");
const serialize = require("./serializers");
const videoService = require("./video.service");
const cache = require("./cache.service");
const { decodeCursor, paginate } = require("../utils/cursor");

const PROFILE_TTL_SEC = 60;

async function loadPublicUser({ id, username }) {
  if (id) {
    return cache.wrap(cache.keys.userProfile(id), PROFILE_TTL_SEC, async () => {
      const row = await userModel.findPublicById(id);
      return row ? serialize.publicUser(row) : null;
    });
  }
  const row = await userModel.findPublicByUsername(username);
  return row ? serialize.publicUser(row) : null;
}

exports.getProfile = async ({ id, username, viewerId }) => {
  const user = await loadPublicUser({ id, username });
  if (!user) throw AppError.notFound("User not found");

  const isMe = Boolean(viewerId) && String(viewerId) === user.id;
  const follows = viewerId && !isMe ? (await followModel.followedIds(viewerId, [user.id])).has(user.id) : false;
  const videos = await exports.listVideos({ userId: user.id, viewerId, limit: 12 });

  return {
    user: { ...user, viewer: { isMe, follows } },
    videos: videos.items,
    videosNextCursor: videos.nextCursor,
  };
};

exports.listVideos = async ({ userId, viewerId, cursor, limit }) => {
  const rows = await videoModel.listByUser({ userId, cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit);
  return { items: await videoService.decorate(page.items, viewerId), nextCursor: page.nextCursor };
};

exports.listSaved = async ({ userId, cursor, limit }) => {
  const rows = await videoModel.listSavedByUser({ userId, cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit, "saved_cursor_ts");
  return { items: await videoService.decorate(page.items, userId), nextCursor: page.nextCursor };
};

exports.updateMe = async (userId, fields) => {
  if (fields.username) {
    const current = await userModel.findPrivateById(userId);
    if (current && current.username.toLowerCase() !== fields.username.toLowerCase()) {
      if (await userModel.usernameExists(fields.username)) {
        throw AppError.conflict("Username is already taken", "USERNAME_TAKEN");
      }
    }
  }
  const updated = await userModel.updateProfile(userId, fields);
  if (!updated) throw AppError.notFound("User not found");
  await cache.del(cache.keys.userProfile(userId));
  return serialize.privateUser(updated);
};

exports.follow = async ({ followerId, followeeId }) => {
  if (String(followerId) === String(followeeId)) throw AppError.badRequest("You cannot follow yourself");
  const target = await userModel.findPublicById(followeeId);
  if (!target) throw AppError.notFound("User not found");
  await followModel.follow(followerId, followeeId);
  await cache.del(cache.keys.userProfile(followerId), cache.keys.userProfile(followeeId));
  return { following: true };
};

exports.unfollow = async ({ followerId, followeeId }) => {
  await followModel.unfollow(followerId, followeeId);
  await cache.del(cache.keys.userProfile(followerId), cache.keys.userProfile(followeeId));
  return { following: false };
};

async function decorateUserList(rows, viewerId) {
  const ids = rows.map((r) => String(r.id));
  const followed = await followModel.followedIds(viewerId, ids);
  return rows.map((r) => ({ ...serialize.userListItem(r), viewer: { follows: followed.has(String(r.id)) } }));
}

exports.listFollowers = async ({ userId, viewerId, cursor, limit }) => {
  const rows = await followModel.listFollowers({ userId, cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit, "followed_cursor_ts");
  return { items: await decorateUserList(page.items, viewerId), nextCursor: page.nextCursor };
};

exports.listFollowing = async ({ userId, viewerId, cursor, limit }) => {
  const rows = await followModel.listFollowing({ userId, cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit, "followed_cursor_ts");
  return { items: await decorateUserList(page.items, viewerId), nextCursor: page.nextCursor };
};

exports.search = async ({ q, viewerId, limit }) => {
  const term = q.trim().replace(/^[@#]/, "");
  if (!term) return { users: [], hashtags: [] };
  const escaped = term.replace(/[\\%_]/g, (c) => `\\${c}`);
  const [users, hashtags] = await Promise.all([
    q.trim().startsWith("#") ? [] : userModel.searchByUsername(escaped, limit),
    /^[A-Za-z0-9_]+$/.test(term) ? hashtagModel.searchPrefix(term, limit) : [],
  ]);
  return {
    users: await decorateUserList(users, viewerId),
    hashtags: hashtags.map((h) => ({ tag: h.tag, videoCount: Number(h.video_count) })),
  };
};

exports.hashtagVideos = async ({ tag, viewerId, cursor, limit }) => {
  const hashtag = await hashtagModel.findByTag(tag);
  if (!hashtag) throw AppError.notFound("Hashtag not found");
  const rows = await videoModel.listByHashtag({ tag, cursor: decodeCursor(cursor), limit });
  const page = paginate(rows, limit);
  return {
    hashtag: { tag: hashtag.tag, videoCount: Number(hashtag.video_count) },
    items: await videoService.decorate(page.items, viewerId),
    nextCursor: page.nextCursor,
  };
};
