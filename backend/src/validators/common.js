const { z } = require("zod");

const id = z
  .union([z.string(), z.number()])
  .transform(String)
  .refine((v) => /^[1-9]\d{0,18}$/.test(v), "must be a positive integer id");

const pageQuery = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const username = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._]{3,30}$/, "must be 3-30 characters: letters, numbers, dots or underscores");

module.exports = { z, id, pageQuery, username };
