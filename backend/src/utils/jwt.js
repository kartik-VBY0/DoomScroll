const jwt = require("jsonwebtoken");
const env = require("../config/env");

const ISSUER = "scroll-api";

exports.signAccessToken = (userId) =>
  jwt.sign({ userId: String(userId), typ: "access" }, env.JWT_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
    issuer: ISSUER,
  });

exports.verifyAccessToken = (token) => {
  const payload = jwt.verify(token, env.JWT_SECRET, { issuer: ISSUER });
  if (payload.typ !== "access") throw new Error("Wrong token type");
  return payload;
};
