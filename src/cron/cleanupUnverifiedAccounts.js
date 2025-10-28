const cron = require('node-cron');
const User = require('../models/user.model');
const RefreshToken = require('../models/refreshToken.model');
const logger = require('../utils/logger');

// Run daily at 02:00 AM
// If an account is still unverified 30 days after creation, remove any refresh tokens it owns
// and clear the email verification token so the user has to request a new one.
cron.schedule('0 2 * * *', async () => {
  const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000; // ms in 30 days
  const cutoffDate = new Date(Date.now() - THIRTY_DAYS);

  try {
    // Find unverified users older than the cutoff
    const unverifiedUsers = await User.find({
      isVerified: false,
      createdAt: { $lte: cutoffDate },
    }).select('_id');

    if (unverifiedUsers.length === 0) return; // nothing to do

    const userIds = unverifiedUsers.map((u) => u._id);

    // Delete their refresh tokens
    const tokenResult = await RefreshToken.deleteMany({ user: { $in: userIds } });

    // Clear their email verification tokens & expiry (they will need to request a new one)
    const userResult = await User.updateMany(
      { _id: { $in: userIds } },
      {
        $unset: {
          emailVerificationToken: '',
          emailVerificationExpire: '',
        },
      }
    );

    logger.info(
      `Cron: Cleaned ${unverifiedUsers.length} unverified accounts older than 30 days – removed ${tokenResult.deletedCount} refresh tokens and cleared ${userResult.modifiedCount} verification tokens.`
    );
  } catch (err) {
    logger.error(`Cron error cleaning unverified accounts: ${err.message}`);
  }
});

module.exports = cron;
