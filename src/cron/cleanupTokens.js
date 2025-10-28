const cron = require('node-cron');
const RefreshToken = require('../models/refreshToken.model');
const logger = require('../utils/logger');

// Runs at minute 0 of every hour
cron.schedule('0 * * * *', async () => {
  try {
    const result = await RefreshToken.deleteMany({ expiresAt: { $lte: new Date() } });
    if (result.deletedCount > 0) {
      logger.info(`Cron: Deleted ${result.deletedCount} expired refresh tokens.`);
    }
  } catch (err) {
    logger.error(`Cron error deleting refresh tokens: ${err.message}`);
  }
});

module.exports = cron;
