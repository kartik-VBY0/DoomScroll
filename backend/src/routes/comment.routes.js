const express = require("express");
const c = require("../controllers/comment.controller");
const { requireAuth } = require("../middleware/auth.middleware");
const validate = require("../middleware/validate");
const s = require("../validators/schemas");

const router = express.Router();

router.get("/:commentId/replies", validate({ params: s.commentIdParams, query: s.pageQuery }), c.listReplies);
router.delete("/:commentId", requireAuth, validate({ params: s.commentIdParams }), c.remove);

module.exports = router;
