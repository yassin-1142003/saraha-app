const ErrorResponse = require('../utils/errorResponse');

// Simple in-memory sliding window rate limiter
// Defaults: 10 requests per minute per IP per target (e.g., per userId on message send)
module.exports = function rateLimit(options = {}) {
  const windowMs = options.windowMs || 60 * 1000;
  const max = options.max || 10;
  const store = new Map(); // key -> [timestamps]

  return (req, res, next) => {
    const target = req.params && req.params.userId ? `:${req.params.userId}` : `:${req.originalUrl}`;
    const key = `${req.ip}${target}`;
    const now = Date.now();

    let timestamps = store.get(key) || [];
    timestamps = timestamps.filter((ts) => now - ts < windowMs);

    if (timestamps.length >= max) {
      return next(new ErrorResponse('Too many requests, please try again later', 429));
    }

    timestamps.push(now);
    store.set(key, timestamps);
    next();
  };
}
