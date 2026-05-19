const express = require("express");
const { getUserProfile, uploadAvatar } = require("../controllers/user.controller");
const authMiddleware = require("../middleware/auth.middleware");
const avatarUpload = require("../middleware/avatarUpload.middleware");

const router = express.Router();

router.get("/:userId", getUserProfile);
router.post("/:userId/avatar", authMiddleware, avatarUpload.single("avatar"), uploadAvatar);

module.exports = router;