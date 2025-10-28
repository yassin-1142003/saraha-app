const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    to: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: {
      type: String,
      required: true,
      maxlength: 500,
    },
    read: {
      type: Boolean,
      default: false,
    },
    deleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Optimize queries that fetch recipient messages by newest first
messageSchema.index({ to: 1, deleted: 1, createdAt: -1 });

module.exports = mongoose.model('Message', messageSchema);
