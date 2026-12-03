const express = require("express");
const v = require("../controllers/video.controller");
const comments = require("../controllers/comment.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth.middleware");
const validate = require("../middleware/validate");
const s = require("../validators/schemas");
const { writeLimiter, commentLimiter, uploadLimiter } = require("../middleware/rateLimit.middleware");

const router = express.Router();
const byId = { params: s.videoIdParams };

router.get("/", optionalAuth, validate({ query: s.pageQuery }), v.listRecent);
router.post("/", requireAuth, uploadLimiter, validate({ body: s.publishVideoBody }), v.publishVideo);
router.get("/:videoId", optionalAuth, validate(byId), v.getVideo);
router.delete("/:videoId", requireAuth, validate(byId), v.deleteVideo);

router.put("/:videoId/like", requireAuth, writeLimiter, validate(byId), v.like);
router.delete("/:videoId/like", requireAuth, writeLimiter, validate(byId), v.unlike);
router.put("/:videoId/save", requireAuth, writeLimiter, validate(byId), v.save);
router.delete("/:videoId/save", requireAuth, writeLimiter, validate(byId), v.unsave);

router.get("/:videoId/comments", validate({ ...byId, query: s.pageQuery }), comments.list);
router.post(
  "/:videoId/comments",
  requireAuth,
  commentLimiter,
  validate({ ...byId, body: s.commentBody }),
  comments.create
);

module.exports = router;
