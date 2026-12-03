const { OAuth2Client } = require("google-auth-library");
const env = require("./env");
const AppError = require("../utils/AppError");

function getGoogleOAuthConfig() {
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: env.GOOGLE_CALLBACK_URL,
  };
}

function assertGoogleOAuthConfig() {
  const { clientId, clientSecret, redirectUri } = getGoogleOAuthConfig();
  if (!clientId || !clientSecret || !redirectUri) {
    throw new AppError(
      500,
      "Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_CALLBACK_URL."
    );
  }
}

function createGoogleOAuthClient() {
  const { clientId, clientSecret, redirectUri } = getGoogleOAuthConfig();
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

module.exports = { getGoogleOAuthConfig, assertGoogleOAuthConfig, createGoogleOAuthClient };
