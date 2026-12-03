const AppError = require("../utils/AppError");

/**
 * validate({ params, query, body }) — each a zod schema. Parsed values replace the
 * originals (req.query is read-only in Express 5, so parsed query goes to req.validQuery).
 */
module.exports = (schemas) => (req, res, next) => {
  for (const key of ["params", "query", "body"]) {
    const schema = schemas[key];
    if (!schema) continue;
    const result = schema.safeParse(req[key] ?? {});
    if (!result.success) {
      const issue = result.error.issues[0];
      const field = issue.path.join(".");
      return next(new AppError(400, field ? `${field}: ${issue.message}` : issue.message, "VALIDATION_ERROR"));
    }
    if (key === "query") req.validQuery = result.data;
    else req[key] = result.data;
  }
  return next();
};
