const fs = require("fs/promises");
const cloudinary = require("../config/cloudinary");
const userModel = require("../models/user.model");
const videoModel = require("../models/video.model");

exports.getUserProfile = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const user = await userModel.findUserById(userId);

    if (!user) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }

    const videos = await videoModel.listVideosByUser(userId);
    res.status(200).json({
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        avatarUrl: user.avatar_url || null,
        createdAt: user.created_at,
      },
      videos,
    });
  } catch (error) {
    next(error);
  }
};

exports.uploadAvatar = async (req, res, next) => {
  try {
    const { userId } = req.params;

    if (String(req.userId) !== String(userId)) {
      const error = new Error("Forbidden");
      error.statusCode = 403;
      throw error;
    }

    if (!req.file) {
      const error = new Error("Avatar image is required");
      error.statusCode = 400;
      throw error;
    }

    const uploadResult = await cloudinary.uploader.upload(req.file.path, {
      resource_type: "image",
      folder: "scroll-avatars",
    });

    await fs.unlink(req.file.path);

    const updated = await userModel.updateAvatarUrl({
      userId,
      avatarUrl: uploadResult.secure_url,
    });

    res.status(200).json({
      user: {
        id: updated.id,
        email: updated.email,
        username: updated.username,
        avatarUrl: updated.avatar_url || null,
        createdAt: updated.created_at,
      },
    });
  } catch (error) {
    next(error);
  }
};
