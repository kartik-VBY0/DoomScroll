const express = require("express");
const c = require("../controllers/user.controller");
const { requireAuth, optionalAuth } = require("../middleware/auth.middleware");
const validate = require("../middleware/validate");
const s = require("../validators/schemas");
const { writeLimiter } = require("../middleware/rateLimit.middleware");

const router = express.Router();
const byId = { params: s.userIdParams };

// "me" routes first so they don't match /:userId.
router.get("/me/saved", requireAuth, validate({ query: s.pageQuery }), c.listSaved);
router.patch("/me", requireAuth, writeLimiter, validate({ body: s.updateMeBody }), c.updateMe);
router.post("/me/avatar", requireAuth, writeLimiter, validate({ body: s.avatarBody }), c.setAvatar);

router.get("/by-username/:username", optionalAuth, validate({ params: s.usernameParams }), c.getByUsername);
router.get("/:userId", optionalAuth, validate(byId), c.getById);
router.get("/:userId/videos", optionalAuth, validate({ ...byId, query: s.pageQuery }), c.listVideos);
router.get("/:userId/followers", optionalAuth, validate({ ...byId, query: s.pageQuery }), c.listFollowers);
router.get("/:userId/following", optionalAuth, validate({ ...byId, query: s.pageQuery }), c.listFollowing);
router.put("/:userId/follow", requireAuth, writeLimiter, validate(byId), c.follow);
router.delete("/:userId/follow", requireAuth, writeLimiter, validate(byId), c.unfollow);

module.exports = router;
