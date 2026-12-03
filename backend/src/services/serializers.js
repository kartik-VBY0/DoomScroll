const n = (v) => (v == null ? 0 : Number(v));

exports.author = (row) => ({
  id: String(row.user_id ?? row.id),
  username: row.username,
  displayName: row.display_name || null,
  avatarUrl: row.avatar_url || null,
});

exports.video = (row, extra = {}) => ({
  id: String(row.id),
  title: row.title || null,
  caption: row.caption || null,
  videoUrl: row.video_url,
  hlsUrl: row.hls_url || null,
  thumbUrl: row.thumb_url || null,
  durationMs: row.duration_ms ?? null,
  width: row.width ?? null,
  height: row.height ?? null,
  createdAt: row.created_at,
  author: exports.author(row),
  stats: {
    likes: n(row.like_count),
    comments: n(row.comment_count),
    saves: n(row.save_count),
    views: n(row.view_count),
    shares: n(row.share_count),
  },
  tags: extra.tags || [],
  viewer: extra.viewer || { liked: false, saved: false, followsAuthor: false, isOwner: false },
});

exports.publicUser = (row) => ({
  id: String(row.id),
  username: row.username,
  displayName: row.display_name || null,
  bio: row.bio || null,
  avatarUrl: row.avatar_url || null,
  stats: {
    followers: n(row.follower_count),
    following: n(row.following_count),
    videos: n(row.video_count),
  },
  createdAt: row.created_at,
});

exports.privateUser = (row) => ({
  ...exports.publicUser(row),
  email: row.email,
  emailVerified: Boolean(row.email_verified),
  authProvider: row.auth_provider,
});

exports.userListItem = (row) => ({
  id: String(row.id),
  username: row.username,
  displayName: row.display_name || null,
  avatarUrl: row.avatar_url || null,
  followers: n(row.follower_count),
});

exports.comment = (row) => ({
  id: String(row.id),
  videoId: String(row.video_id),
  parentId: row.parent_id ? String(row.parent_id) : null,
  body: row.body,
  replyCount: n(row.reply_count),
  createdAt: row.created_at,
  author: { id: String(row.user_id), username: row.username, avatarUrl: row.avatar_url || null },
});
