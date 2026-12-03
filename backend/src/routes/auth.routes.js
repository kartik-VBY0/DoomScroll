const express = require("express");
const c = require("../controllers/auth.controller");
const { requireAuth } = require("../middleware/auth.middleware");
const validate = require("../middleware/validate");
const s = require("../validators/schemas");
const { authLimiter } = require("../middleware/rateLimit.middleware");

const router = express.Router();

router.post("/signup", authLimiter, validate({ body: s.signupBody }), c.signup);
router.post("/login", authLimiter, validate({ body: s.loginBody }), c.login);
router.post("/refresh", c.refresh);
router.post("/logout", c.logout);
router.get("/me", requireAuth, c.me);
router.get("/google", authLimiter, c.googleAuthStart);
router.get("/google/callback", c.googleAuthCallback);
router.post("/google/exchange", authLimiter, validate({ body: s.exchangeBody }), c.googleExchange);

module.exports = router;
