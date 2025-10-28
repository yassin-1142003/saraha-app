const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');

// Sizes map
const sizes = {
  small: 128,
  medium: 256,
  large: 512,
};

// @desc    Upload & resize avatar
// @route   PUT /api/users/avatar
// @access  Private (req.user populated by protect middleware)
exports.updateAvatar = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new ErrorResponse('Avatar image is required', 400));
  }

  // Ensure avatars directory exists
  const avatarsDir = path.join(__dirname, '..', '..', 'public', 'avatars');
  if (!fs.existsSync(avatarsDir)) {
    fs.mkdirSync(avatarsDir, { recursive: true });
  }

  const ext = 'jpg';
  const timestamp = Date.now();
  const avatarUrls = {};
  const promises = Object.entries(sizes).map(async ([label, dimension]) => {
    const fileName = `${req.user.id}-${timestamp}-${label}.${ext}`;
    const filePath = path.join(avatarsDir, fileName);
    await sharp(req.file.buffer)
      .resize(dimension, dimension)
      .jpeg({ quality: 80 })
      .toFile(filePath);
    avatarUrls[label] = `/avatars/${fileName}`;
  });

  await Promise.all(promises);

  // Save paths in user document
  req.user.avatar = avatarUrls;
  await req.user.save();

  res.status(200).json({ success: true, data: avatarUrls });
});
