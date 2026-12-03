const env = require("../config/env");
const authService = require("../services/auth.service");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");

const REFRESH_COOKIE = "scroll_rt";
const STATE_COOKIE = "scroll_oauth_state";

const baseCookie = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE || env.COOKIE_SAMESITE === "none",
  sameSite: env.COOKIE_SAMESITE,
});

function sendSession(res, session, status = 200) {
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    ...baseCookie(),
    path: "/api/auth",
    expires: session.refreshExpiresAt,
  });
  res.status(status).json({ user: session.user, token: session.token });
}

const ctx = (req) => ({ userAgent: req.get("user-agent") });

exports.signup = asyncHandler(async (req, res) => {
  sendSession(res, await authService.signup(req.body, ctx(req)), 201);
});

exports.login = asyncHandler(async (req, res) => {
  sendSession(res, await authService.login(req.body, ctx(req)));
});

exports.refresh = asyncHandler(async (req, res) => {
  try {
    sendSession(res, await authService.refresh(req.cookies?.[REFRESH_COOKIE], ctx(req)));
  } catch (error) {
    if (error.statusCode === 401) res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: "/api/auth" });
    throw error;
  }
});

exports.logout = asyncHandler(async (req, res) => {
  await authService.logout(req.cookies?.[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie(), path: "/api/auth" });
  res.status(204).end();
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ user: await authService.getCurrentUser(req.userId) });
});

exports.googleAuthStart = asyncHandler(async (req, res) => {
  const state = authService.createOAuthState();
  const url = authService.getGoogleAuthUrl(state);
  res.cookie(STATE_COOKIE, state, { ...baseCookie(), sameSite: "lax", path: "/api/auth/google", maxAge: 10 * 60 * 1000 });
  res.redirect(url);
});

exports.googleAuthCallback = async (req, res) => {
  const frontendUrl = new URL(env.FRONTEND_OAUTH_SUCCESS_URL || `${env.FRONTEND_ORIGIN}/auth/login`);
  const expectedState = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, { ...baseCookie(), sameSite: "lax", path: "/api/auth/google" });

  try {
    if (req.query.error) throw AppError.badRequest(`Google sign-in was cancelled (${req.query.error})`);
    if (!authService.statesMatch(req.query.state, expectedState)) {
      throw AppError.badRequest("Sign-in session expired, please try again");
    }
    const loginCode = await authService.handleGoogleCallback(req.query.code);
    frontendUrl.searchParams.set("code", loginCode);
  } catch (error) {
    req.log?.warn({ err: error.message }, "Google OAuth callback failed");
    frontendUrl.searchParams.set("error", error.expose ? error.message : "Google sign-in failed");
  }
  res.redirect(frontendUrl.toString());
};

exports.googleExchange = asyncHandler(async (req, res) => {
  sendSession(res, await authService.exchangeLoginCode(req.body.code, ctx(req)));
});
