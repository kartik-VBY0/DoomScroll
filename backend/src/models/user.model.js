const db = require("../config/db");

const PUBLIC_COLUMNS = `
  id, username, display_name, bio, avatar_url,
  follower_count, following_count, video_count, created_at
`;
const PRIVATE_COLUMNS = `${PUBLIC_COLUMNS}, email, email_verified, auth_provider`;

exports.findAuthByEmail = async (email) => {
  const { rows } = await db.query(
    `SELECT ${PRIVATE_COLUMNS}, password_hash, google_sub
     FROM users WHERE email = $1 AND deleted_at IS NULL LIMIT 1`,
    [email]
  );
  return rows[0] || null;
};

exports.findByGoogleSub = async (sub) => {
  const { rows } = await db.query(
    `SELECT ${PRIVATE_COLUMNS} FROM users WHERE google_sub = $1 AND deleted_at IS NULL LIMIT 1`,
    [sub]
  );
  return rows[0] || null;
};

exports.findPrivateById = async (id) => {
  const { rows } = await db.query(
    `SELECT ${PRIVATE_COLUMNS} FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

exports.findPublicById = async (id) => {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

exports.findPublicByUsername = async (username) => {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS} FROM users WHERE username = $1 AND deleted_at IS NULL LIMIT 1`,
    [username]
  );
  return rows[0] || null;
};

exports.usernameExists = async (username) => {
  const { rows } = await db.query("SELECT 1 FROM users WHERE username = $1 LIMIT 1", [username]);
  return rows.length > 0;
};

exports.createUser = async ({ email, username, passwordHash = null, authProvider = "local", googleSub = null, emailVerified = false, displayName = null, avatarUrl = null }) => {
  const { rows } = await db.query(
    `INSERT INTO users (email, username, password_hash, auth_provider, google_sub, email_verified, display_name, avatar_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${PRIVATE_COLUMNS}`,
    [email, username, passwordHash, authProvider, googleSub, emailVerified, displayName, avatarUrl]
  );
  return rows[0];
};

exports.linkGoogle = async ({ userId, googleSub }) => {
  const { rows } = await db.query(
    `UPDATE users SET google_sub = $2, email_verified = TRUE
     WHERE id = $1 RETURNING ${PRIVATE_COLUMNS}`,
    [userId, googleSub]
  );
  return rows[0] || null;
};

exports.updateProfile = async (userId, fields) => {
  const allowed = { displayName: "display_name", bio: "bio", username: "username", avatarUrl: "avatar_url" };
  const sets = [];
  const values = [userId];
  for (const [key, column] of Object.entries(allowed)) {
    if (fields[key] !== undefined) {
      values.push(fields[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (!sets.length) return exports.findPrivateById(userId);
  const { rows } = await db.query(
    `UPDATE users SET ${sets.join(", ")} WHERE id = $1 AND deleted_at IS NULL RETURNING ${PRIVATE_COLUMNS}`,
    values
  );
  return rows[0] || null;
};

exports.searchByUsername = async (q, limit) => {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}
     FROM users
     WHERE deleted_at IS NULL AND (username::text ILIKE $1 || '%' OR username::text % $1)
     ORDER BY (username::text ILIKE $1 || '%') DESC, similarity(username::text, $1) DESC, follower_count DESC
     LIMIT $2`,
    [q, limit]
  );
  return rows;
};
