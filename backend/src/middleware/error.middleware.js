const { logger } = require("../utils/logger");

const PG_ERRORS = {
  23505: [409, "Already exists"],
  23503: [404, "Referenced resource not found"],
  23514: [400, "Value violates a constraint"],
  "22P02": [400, "Invalid input"],
  22001: [400, "Value too long"],
  "57014": [503, "Request timed out, please retry"],
};

const PG_CONSTRAINT_MESSAGES = {
  users_username_key: "Username is already taken",
  users_email_key: "An account with this email already exists",
  users_username_format: "Username must be 3-30 characters: letters, numbers, dots or underscores",
  follows_not_self: "You cannot follow yourself",
};

// eslint-disable-next-line no-unused-vars
module.exports = function errorMiddleware(err, req, res, next) {
  let statusCode = err.statusCode || err.status || 500;
  let message = err.expose || statusCode < 500 ? err.message : "Internal Server Error";
  let code = err.expose && typeof err.code === "string" ? err.code : undefined;

  if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Malformed JSON body";
  } else if (err.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body too large";
  } else if (err.code && PG_ERRORS[err.code]) {
    [statusCode, message] = PG_ERRORS[err.code];
    if (err.constraint && PG_CONSTRAINT_MESSAGES[err.constraint]) message = PG_CONSTRAINT_MESSAGES[err.constraint];
    code = undefined;
  }

  if (statusCode >= 500) {
    (req.log || logger).error({ err }, "Unhandled error");
  }

  res.status(statusCode).json({ message, ...(code ? { code } : {}) });
};
