const db = require("../config/db");

exports.create = async ({ userId, tokenHash, familyId, expiresAt, userAgent }) => {
  const { rows } = await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at, user_agent)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [userId, tokenHash, familyId, expiresAt, userAgent ? userAgent.slice(0, 300) : null]
  );
  return rows[0];
};

exports.findByHash = async (tokenHash) => {
  const { rows } = await db.query(
    "SELECT id, user_id, family_id, expires_at, revoked_at, replaced_by FROM refresh_tokens WHERE token_hash = $1",
    [tokenHash]
  );
  return rows[0] || null;
};

/** Marks a token used; returns false if it was already revoked (concurrent reuse). */
exports.revoke = async (id, replacedBy = null) => {
  const { rowCount } = await db.query(
    "UPDATE refresh_tokens SET revoked_at = NOW(), replaced_by = $2 WHERE id = $1 AND revoked_at IS NULL",
    [id, replacedBy]
  );
  return rowCount > 0;
};

exports.setReplacedBy = async (id, replacedBy) => {
  await db.query("UPDATE refresh_tokens SET replaced_by = $2 WHERE id = $1", [id, replacedBy]);
};

exports.revokeFamily = async (familyId) => {
  await db.query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL", [familyId]);
};

exports.deleteExpired = async () => {
  const { rowCount } = await db.query(
    "DELETE FROM refresh_tokens WHERE expires_at < NOW() - INTERVAL '7 days'"
  );
  return rowCount;
};
