const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const env = require("../config/env");
const AppError = require("../utils/AppError");
const { signAccessToken } = require("../utils/jwt");
const { assertGoogleOAuthConfig, createGoogleOAuthClient, getGoogleOAuthConfig } = require("../config/googleOAuth");
const userModel = require("../models/user.model");
const sessionModel = require("../models/session.model");
const serialize = require("./serializers");
const cache = require("./cache.service");

const BCRYPT_ROUNDS = 12;
const REUSE_GRACE_MS = 20 * 1000;
// Hash for a password that doesn't exist, so login timing doesn't reveal unknown emails.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_ROUNDS);

const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

/** Issues an access token plus a new refresh token (optionally continuing a family). */
async function issueSession(userRow, { userAgent, familyId } = {}) {
  const refreshToken = crypto.randomBytes(48).toString("base64url");
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 3600 * 1000);
  const record = await sessionModel.create({
    userId: userRow.id,
    tokenHash: sha256(refreshToken),
    familyId: familyId || crypto.randomUUID(),
    expiresAt,
    userAgent,
  });
  return {
    user: serialize.privateUser(userRow),
    token: signAccessToken(userRow.id),
    refreshToken,
    refreshExpiresAt: expiresAt,
    sessionId: record.id,
  };
}

exports.signup = async ({ email, username, password }, ctx) => {
  const [emailTaken, usernameTaken] = await Promise.all([
    userModel.findAuthByEmail(email),
    userModel.usernameExists(username),
  ]);
  if (emailTaken) throw AppError.conflict("An account with this email already exists", "EMAIL_TAKEN");
  if (usernameTaken) throw AppError.conflict("Username is already taken", "USERNAME_TAKEN");

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await userModel.createUser({ email, username, passwordHash });
  return issueSession(user, ctx);
};

exports.login = async ({ email, password }, ctx) => {
  const user = await userModel.findAuthByEmail(email);
  const ok = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !user.password_hash || !ok) {
    if (user && !user.password_hash) {
      throw AppError.unauthorized("This account uses Google sign-in", "USE_GOOGLE");
    }
    throw AppError.unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
  }
  return issueSession(user, ctx);
};

/** Rotates a refresh token. Reuse of an already-rotated token revokes the whole family. */
exports.refresh = async (refreshToken, ctx) => {
  if (!refreshToken) throw AppError.unauthorized("No session", "NO_SESSION");
  const record = await sessionModel.findByHash(sha256(refreshToken));
  if (!record) throw AppError.unauthorized("Invalid session", "INVALID_SESSION");
  if (new Date(record.expires_at) < new Date()) throw AppError.unauthorized("Session expired", "SESSION_EXPIRED");

  if (record.revoked_at) {
    // Two tabs refreshing at once is normal; a token replayed later is not.
    const recentlyRotated =
      record.replaced_by != null && Date.now() - new Date(record.revoked_at).getTime() < REUSE_GRACE_MS;
    if (!recentlyRotated) {
      await sessionModel.revokeFamily(record.family_id);
      throw AppError.unauthorized("Session revoked", "SESSION_REVOKED");
    }
  }

  const user = await userModel.findPrivateById(record.user_id);
  if (!user) throw AppError.unauthorized("Account not found", "INVALID_SESSION");

  const session = await issueSession(user, { ...ctx, familyId: record.family_id });
  if (!record.revoked_at) await sessionModel.revoke(record.id, session.sessionId);
  return session;
};

exports.logout = async (refreshToken) => {
  if (!refreshToken) return;
  const record = await sessionModel.findByHash(sha256(refreshToken));
  if (record) await sessionModel.revoke(record.id);
};

exports.getCurrentUser = async (userId) => {
  const user = await userModel.findPrivateById(userId);
  if (!user) throw AppError.notFound("User not found");
  return serialize.privateUser(user);
};

// --- Google OAuth ---------------------------------------------------------------

exports.createOAuthState = () => crypto.randomBytes(24).toString("base64url");

exports.getGoogleAuthUrl = (state) => {
  assertGoogleOAuthConfig();
  return createGoogleOAuthClient().generateAuthUrl({
    access_type: "online",
    prompt: "select_account",
    scope: ["openid", "email", "profile"],
    state,
  });
};

exports.statesMatch = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
};

function usernameSeed(value) {
  const cleaned = (value || "user").toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 20);
  return cleaned.length >= 3 ? cleaned : `${cleaned}user`.slice(0, 20);
}

async function pickUsername(seed) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = attempt === 0 ? seed : `${seed}${crypto.randomInt(1000, 99999)}`;
    if (!(await userModel.usernameExists(candidate))) return candidate;
  }
  return `user${Date.now()}`;
}

/** Exchanges the Google code, finds/creates the user, returns a one-time login code. */
exports.handleGoogleCallback = async (code) => {
  if (!code) throw AppError.badRequest("Missing Google authorization code");
  assertGoogleOAuthConfig();

  const client = createGoogleOAuthClient();
  const { tokens } = await client.getToken(code);
  if (!tokens.id_token) throw AppError.unauthorized("Google OAuth failed: id_token missing");

  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: getGoogleOAuthConfig().clientId });
  const payload = ticket.getPayload() || {};
  const email = payload.email?.toLowerCase();
  if (!email || !payload.email_verified) {
    throw AppError.badRequest("Your Google account must have a verified email");
  }

  let user = await userModel.findByGoogleSub(payload.sub);
  if (!user) {
    const existing = await userModel.findAuthByEmail(email);
    if (existing) {
      user = await userModel.linkGoogle({ userId: existing.id, googleSub: payload.sub });
    } else {
      user = await userModel.createUser({
        email,
        username: await pickUsername(usernameSeed(payload.given_name || payload.name || email.split("@")[0])),
        authProvider: "google",
        googleSub: payload.sub,
        emailVerified: true,
        displayName: payload.name?.slice(0, 50) || null,
        avatarUrl: payload.picture || null,
      });
    }
  }

  const loginCode = crypto.randomBytes(32).toString("base64url");
  await cache.setJSON(`oauth:code:${loginCode}`, { userId: String(user.id) }, 60);
  return loginCode;
};

exports.exchangeLoginCode = async (loginCode, ctx) => {
  const data = await cache.takeOnce(`oauth:code:${loginCode}`);
  if (!data?.userId) throw AppError.unauthorized("Login link expired, please try again", "INVALID_CODE");
  const user = await userModel.findPrivateById(data.userId);
  if (!user) throw AppError.unauthorized("Account not found");
  return issueSession(user, ctx);
};
