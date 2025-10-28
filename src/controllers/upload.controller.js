const cloudinary = require('../config/cloudinary');
const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');
const streamifier = require('streamifier');

// @desc    Upload a single image to Cloudinary
// @route   POST /api/upload
// @access  Private (authenticated)
exports.uploadImage = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new ErrorResponse('Image file is required', 400));
  }

  // Upload buffer to Cloudinary using upload_stream
  const streamUpload = () => {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'saraha',
          resource_type: 'image',
          transformation: [
            { quality: 'auto' },
            { fetch_format: 'auto' },
          ],
        },
        (error, result) => {
          if (result) {
            resolve(result);
          } else {
            reject(error);
          }
        },
      );

      streamifier.createReadStream(req.file.buffer).pipe(stream);
    });
  };

  try {
    const result = await streamUpload();
    return res.status(201).json({ success: true, url: result.secure_url });
  } catch (err) {
    return next(new ErrorResponse(`Cloudinary upload failed: ${err.message}`, 500));
  }
});
