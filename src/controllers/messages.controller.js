const Message = require('../models/message.model');
const User = require('../models/user.model');
const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');
const sendEmail = require('../utils/sendEmail');

// @desc    Send anonymous message to a user
// @route   POST /api/messages/:userId
// @access  Public
exports.sendMessage = asyncHandler(async (req, res, next) => {
  const { userId } = req.params;
  const { text } = req.body;

  if (!text || text.trim().length === 0) {
    return next(new ErrorResponse('Message text is required', 400));
  }

  if (text.length > 500) {
    return next(new ErrorResponse('Message too long (max 500 chars)', 400));
  }

  const recipient = await User.findById(userId);

  if (!recipient) {
    return next(new ErrorResponse('Recipient not found', 404));
  }

  const message = await Message.create({ to: recipient._id, text });

  // Optional: send email notification
  try {
    await sendEmail({
      email: recipient.email,
      subject: 'You received a new anonymous message',
      message: `You have received a new anonymous message on Saraha. Log in to view it.`,
    });
  } catch (err) {
    // Fail silently; not critical
  }

  res.status(201).json({ success: true, data: message });
});

// @desc    Get messages for logged-in user (with pagination)
// @route   GET /api/messages
// @access  Private
exports.getMessages = asyncHandler(async (req, res, next) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const [messages, total] = await Promise.all([
    Message.find({ to: req.user.id, deleted: false })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Message.countDocuments({ to: req.user.id, deleted: false }),
  ]);

  res.status(200).json({
    success: true,
    count: messages.length,
    total,
    page,
    pages: Math.ceil(total / limit),
    data: messages,
  });
});

// @desc    Delete a message
// @route   DELETE /api/messages/:id
// @access  Private
exports.deleteMessage = asyncHandler(async (req, res, next) => {
  const { id } = req.params;

  const message = await Message.findOne({ _id: id, to: req.user.id });

  if (!message) {
    return next(new ErrorResponse('Message not found', 404));
  }

  await message.deleteOne();

  res.status(200).json({ success: true, data: {} });
});
