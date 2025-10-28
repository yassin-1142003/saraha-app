const express = require('express');
const router = express.Router();
const {
  sendMessage,
  getMessages,
  deleteMessage,
} = require('../controllers/messages.controller');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { messageSchema } = require('../validation/messages.validation');
const rateLimitMessages = require('../middleware/rateLimit');

// Public route to send message
router.post('/:userId', rateLimitMessages(), validate(messageSchema), sendMessage);

// Protected routes for the recipient
router.use(protect);
router.get('/', getMessages);
router.delete('/:id', deleteMessage);

module.exports = router;
