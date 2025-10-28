const express = require('express');
const router = express.Router();
const uploadMiddleware = require('../middleware/upload');
const { protect } = require('../middleware/auth');
const { uploadImage } = require('../controllers/upload.controller');

// Protect all routes below
router.use(protect);

// @route   POST /api/upload
// @desc    Upload an image to Cloudinary
// @access  Private
router.post('/', uploadMiddleware.single('image'), uploadImage);

module.exports = router;
