const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { updateAvatar } = require('../controllers/users.controller');

router.use(protect);
router.put('/avatar', upload.single('avatar'), updateAvatar);

module.exports = router;
