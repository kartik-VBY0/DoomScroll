const { verifyAccessToken } = require("../utils/jwt");

function readUserId(req) {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) return { missing: true };
  try {
    return { userId: verifyAccessToken(token).userId };
  } catch (error) {
    return { invalid: true, expired: error.name === "TokenExpiredError" };
  }
}

/** Requires a valid access token; sets req.userId (string). */
function requireAuth(req, res, next) {
  const result = readUserId(req);
  if (result.userId) {
    req.userId = result.userId;
    return next();
  }
  return res.status(401).json({
    message: result.missing ? "Unauthorized" : "Invalid or expired token",
    code: result.expired ? "TOKEN_EXPIRED" : "UNAUTHORIZED",
  });
}

/** Sets req.userId when a valid token is present; never rejects. */
function optionalAuth(req, res, next) {
  const result = readUserId(req);
  if (result.userId) req.userId = result.userId;
  else if (result.expired) {
    // Let the client know it should refresh, without failing public reads.
    res.setHeader("X-Token-Expired", "1");
  }
  next();
}

module.exports = requireAuth;
module.exports.requireAuth = requireAuth;
module.exports.optionalAuth = optionalAuth;
