const express = require("express");
const c = require("../controllers/discovery.controller");
const v = require("../controllers/video.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth.middleware");
const validate = require("../middleware/validate");
const s = require("../validators/schemas");
const { uploadLimiter, viewLimiter } = require("../middleware/rateLimit.middleware");

const router = express.Router();

router.get("/feed/for-you", optionalAuth, validate({ query: s.pageQuery }), c.forYou);
router.get("/feed/following", requireAuth, validate({ query: s.pageQuery }), c.following);
router.get("/search", optionalAuth, validate({ query: s.searchQuery }), c.search);
router.get("/hashtags/:tag/videos", optionalAuth, validate({ params: s.tagParams, query: s.pageQuery }), c.hashtagVideos);
router.post("/views", optionalAuth, viewLimiter, validate({ body: s.viewsBody }), c.recordViews);
router.post(
  "/uploads/signature",
  requireAuth,
  uploadLimiter,
  validate({ body: s.uploadSignatureBody }),
  v.createUploadSignature
);

module.exports = router;
