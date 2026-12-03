const { z, id, pageQuery, username } = require("./common");

const email = z.string().trim().toLowerCase().email("must be a valid email").max(254);

module.exports = {
  pageQuery,
  videoIdParams: z.object({ videoId: id }),
  userIdParams: z.object({ userId: id }),
  commentIdParams: z.object({ commentId: id }),
  usernameParams: z.object({ username }),
  tagParams: z.object({
    tag: z
      .string()
      .trim()
      .transform((v) => v.replace(/^#/, "").toLowerCase())
      .pipe(z.string().regex(/^[a-z0-9_]{1,50}$/, "invalid hashtag")),
  }),

  signupBody: z.object({
    email,
    username,
    password: z.string().min(8, "must be at least 8 characters").max(128),
  }),
  loginBody: z.object({ email, password: z.string().min(1).max(128) }),
  exchangeBody: z.object({ code: z.string().min(20).max(200) }),

  uploadSignatureBody: z.object({ kind: z.enum(["video", "avatar"]).default("video") }),
  publishVideoBody: z.object({
    publicId: z.string().min(1).max(255),
    title: z.string().trim().max(100).optional().default(""),
    caption: z.string().trim().max(2200).optional().default(""),
    tags: z.array(z.string().max(51)).max(30).optional().default([]),
  }),
  avatarBody: z.object({ publicId: z.string().min(1).max(255) }),
  updateMeBody: z
    .object({
      username: username.optional(),
      displayName: z.string().trim().max(50).nullable().optional(),
      bio: z.string().trim().max(150).nullable().optional(),
    })
    .refine((v) => Object.keys(v).length > 0, "nothing to update"),

  commentBody: z.object({
    body: z.string().trim().min(1, "cannot be empty").max(2200),
    parentId: id.optional(),
  }),

  viewsBody: z.object({
    events: z
      .array(
        z.object({
          videoId: id,
          watchMs: z.coerce.number().int().min(0).max(10 * 60 * 1000).default(0),
          completed: z.boolean().default(false),
        })
      )
      .min(1)
      .max(50),
  }),

  searchQuery: z.object({
    q: z.string().trim().min(1).max(50),
    limit: z.coerce.number().int().min(1).max(25).default(10),
  }),
};
