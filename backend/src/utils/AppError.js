class AppError extends Error {
  constructor(statusCode, message, code) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.expose = true;
  }
}

AppError.badRequest = (msg = "Bad request", code) => new AppError(400, msg, code);
AppError.unauthorized = (msg = "Unauthorized", code) => new AppError(401, msg, code);
AppError.forbidden = (msg = "Forbidden", code) => new AppError(403, msg, code);
AppError.notFound = (msg = "Not found", code) => new AppError(404, msg, code);
AppError.conflict = (msg = "Conflict", code) => new AppError(409, msg, code);

module.exports = AppError;
