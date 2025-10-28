const User = require('../models/user.model');
const RefreshToken = require('../models/refreshToken.model');
const ErrorResponse = require('../utils/errorResponse');
const asyncHandler = require('../middleware/async');
const sendEmail = require('../utils/sendEmail');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = asyncHandler(async (req, res, next) => {
  const { name, email, password } = req.body;
  const normalizedEmail = (email || '').toLowerCase().trim();

  // Check if user already exists
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return next(new ErrorResponse('User already exists', 400));
  }

  // Create user with auto-verification
  const user = await User.create({
    name,
    email: normalizedEmail,
    password,
    isVerified: true, // Auto-verify the user
    emailVerificationToken: undefined,
    emailVerificationExpire: undefined
  });

  // Send token response
  sendTokenResponse(user, 201, res);
});

// @desc    Verify email
// @route   GET /api/auth/verifyemail/:verificationToken
// @access  Public
exports.verifyEmail = asyncHandler(async (req, res, next) => {
  // Get hashed token
  const verificationToken = crypto
    .createHash('sha256')
    .update(req.params.verificationToken)
    .digest('hex');

  const user = await User.findOne({
    emailVerificationToken: verificationToken,
    emailVerificationExpire: { $gt: Date.now() },
  });

  if (!user) {
    return next(new ErrorResponse('Invalid token or token has expired', 400));
  }

  // Update user
  user.isVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpire = undefined;
  await user.save();

  // Send welcome email (non-blocking)
  try {
    await sendEmail({
      email: user.email,
      subject: 'Welcome to Saraha',
      message: `Hi ${user.name}, your email has been verified – enjoy Saraha!`,
    });
  } catch (err) {
    // Optional: log error but don't disrupt response
  }

  sendTokenResponse(user, 200, res);
});

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;
  const normalizedEmail = (email || '').toLowerCase().trim();

  // Validate email & password
  if (!email || !password) {
    return next(new ErrorResponse('Please provide an email and password', 400));
  }

  // Check for user
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    return next(new ErrorResponse('Invalid credentials', 401));
  }

  // Check if password matches
  const isMatch = await user.matchPassword(password);

  if (!isMatch) {
    return next(new ErrorResponse('Invalid credentials', 401));
  }

  // Check if email is verified
  if (!user.isVerified) {
    return next(
      new ErrorResponse('Please verify your email address first', 401)
    );
  }

  sendTokenResponse(user, 200, res);
});

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
exports.getMe = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  res.status(200).json({
    success: true,
    data: user,
  });
});

// @desc    Update user details
// @route   PUT /api/auth/updatedetails
// @access  Private
exports.updateDetails = asyncHandler(async (req, res, next) => {
  const fieldsToUpdate = {
    name: req.body.name,
    email: req.body.email ? req.body.email.toLowerCase().trim() : undefined,
  };

  const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({
    success: true,
    data: user,
  });
});

// @desc    Update password
// @route   PUT /api/auth/updatepassword
// @access  Private
exports.updatePassword = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+password');

  // Check current password
  if (!(await user.matchPassword(req.body.currentPassword))) {
    return next(new ErrorResponse('Password is incorrect', 401));
  }

  user.password = req.body.newPassword;
  await user.save();

  sendTokenResponse(user, 200, res);
});

// @desc    Forgot password
// @route   POST /api/auth/forgotpassword
// @access  Public
exports.forgotPassword = asyncHandler(async (req, res, next) => {
  const email = (req.body.email || '').toLowerCase().trim();
  const user = await User.findOne({ email });

  if (!user) {
    return next(new ErrorResponse('There is no user with that email', 404));
  }

  // Get reset token
  const resetToken = user.getResetPasswordToken();
  await user.save({ validateBeforeSave: false });

  // Create reset url
  const resetUrl = `${process.env.CLIENT_URL}/resetpassword/${resetToken}`;

  const message = `You are receiving this email because you (or someone else) has requested the reset of a password. Please make a PUT request to: \n\n ${resetUrl}`;

  try {
    await sendEmail({
      email: user.email,
      subject: 'Password reset token',
      message,
    });

    res.status(200).json({ success: true, data: 'Email sent' });
  } catch (err) {
    console.error(err);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save({ validateBeforeSave: false });

    return next(new ErrorResponse('Email could not be sent', 500));
  }
});

// @desc    Reset password
// @route   PUT /api/auth/resetpassword/:resettoken
// @access  Public
exports.resetPassword = asyncHandler(async (req, res, next) => {
  // Get hashed token
  const resetPasswordToken = crypto
    .createHash('sha256')
    .update(req.params.resettoken)
    .digest('hex');

  const user = await User.findOne({
    resetPasswordToken,
    resetPasswordExpire: { $gt: Date.now() },
  });

  if (!user) {
    return next(new ErrorResponse('Invalid token', 400));
  }

  // Set new password
  user.password = req.body.password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  sendTokenResponse(user, 200, res);
});

// @desc    Log user out / clear cookie
// @route   GET /api/auth/logout
// @access  Private
exports.logout = asyncHandler(async (req, res, next) => {
  // Delete refresh token document if exists
  if (req.cookies.refreshToken) {
    const hashedToken = RefreshToken.hashToken(req.cookies.refreshToken);
    await RefreshToken.deleteOne({ token: hashedToken });
  }
  // Clear cookies
  const isProd = process.env.NODE_ENV === 'production';
  const sameSite = process.env.COOKIE_SAMESITE || (isProd ? 'none' : 'lax');
  const domain = process.env.COOKIE_DOMAIN || undefined;
  const clearOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/',
    ...(domain ? { domain } : {}),
    expires: new Date(0),
  };
  res.cookie('token', '', clearOpts);
  res.cookie('refreshToken', '', clearOpts);

  res.status(200).json({
    success: true,
    data: {},
  });
});

// @desc    Get new access & refresh tokens using a refresh token
// @route   POST /api/auth/refresh
// @access  Public
exports.refreshToken = asyncHandler(async (req, res, next) => {
  const { refreshToken } = req.cookies;
  if (!refreshToken) {
    return next(new ErrorResponse('Refresh token missing', 401));
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const hashed = RefreshToken.hashToken(refreshToken);

    const storedToken = await RefreshToken.findOne({ token: hashed, user: decoded.id });
    if (!storedToken) {
      return next(new ErrorResponse('Invalid refresh token', 401));
    }

    // Remove old refresh token (rotate)
    await storedToken.deleteOne();

    const user = await User.findById(decoded.id);
    await sendTokenResponse(user, 200, res);
  } catch (err) {
    return next(new ErrorResponse('Invalid refresh token', 401));
  }
});

// @desc    Resend email verification token
// @route   POST /api/auth/resendotp
// @access  Public
exports.resendVerification = asyncHandler(async (req, res, next) => {
  const { email } = req.body;
  if (!email) {
    return next(new ErrorResponse('Email is required', 400));
  }
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) {
    return next(new ErrorResponse('No user found with that email', 404));
  }
  if (user.isVerified) {
    return next(new ErrorResponse('Account already verified', 400));
  }
  const verificationToken = user.getEmailVerificationToken();
  await user.save({ validateBeforeSave: false });

  const verificationUrl = `${process.env.CLIENT_URL}/verify-email/${verificationToken}`;
  const message = `Please verify your email address: \n\n ${verificationUrl}`;

  try {
    await sendEmail({
      email: user.email,
      subject: 'Email Verification Token',
      message,
    });
    res.status(200).json({ success: true, data: 'Verification email sent' });
  } catch (err) {
    user.emailVerificationToken = undefined;
    user.emailVerificationExpire = undefined;
    await user.save({ validateBeforeSave: false });
    return next(new ErrorResponse('Email could not be sent', 500));
  }
});

// @desc    Google OAuth login
// @route   POST /api/auth/google
// @access  Public
const { OAuth2Client } = require('google-auth-library');
const googleClient = process.env.GOOGLE_CLIENT_ID ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID) : null;
exports.googleLogin = asyncHandler(async (req, res, next) => {
  const { idToken } = req.body;
  if (!idToken) {
    return next(new ErrorResponse('idToken is required', 400));
  }
  if (!googleClient) {
    return next(new ErrorResponse('Google client not configured', 500));
  }
  let ticket;
  try {
    ticket = await googleClient.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
  } catch (err) {
    return next(new ErrorResponse('Invalid Google token', 401));
  }
  const payload = ticket.getPayload();
  const email = payload.email;
  let user = await User.findOne({ email });
  if (!user) {
    // create user
    user = await User.create({
      name: payload.name || email.split('@')[0],
      email,
      password: crypto.randomBytes(20).toString('hex'), // random password (unused)
      isVerified: true,
    });
  } else if (!user.isVerified) {
    user.isVerified = true;
    await user.save();
  }
  sendTokenResponse(user, 200, res);
});

// @desc    Logout from all devices
// @route   GET /api/auth/logoutall
// @access  Private
exports.logoutAll = asyncHandler(async (req, res, next) => {
  await RefreshToken.deleteMany({ user: req.user.id });
  const isProd = process.env.NODE_ENV === 'production';
  const sameSite = process.env.COOKIE_SAMESITE || (isProd ? 'none' : 'lax');
  const domain = process.env.COOKIE_DOMAIN || undefined;
  const clearOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/',
    ...(domain ? { domain } : {}),
    expires: new Date(0),
  };
  res.cookie('token', '', clearOpts);
  res.cookie('refreshToken', '', clearOpts);
  res.status(200).json({ success: true });
});

// @desc    Revoke a refresh token
// @route   POST /api/auth/revoke
// @access  Public
exports.revokeToken = asyncHandler(async (req, res, next) => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    return next(new ErrorResponse('refreshToken is required', 400));
  }
  const hashed = RefreshToken.hashToken(refreshToken);
  await RefreshToken.deleteOne({ token: hashed });
  res.status(200).json({ success: true });
});

// Helper to compute expiry milliseconds from env string (e.g., '7d', '15m')
const getExpiryMs = (str) => {
  const match = /^([0-9]+)([smhd])$/.exec(str);
  if (!match) return 0;
  const val = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case 's':
      return val * 1000;
    case 'm':
      return val * 60 * 1000;
    case 'h':
      return val * 60 * 60 * 1000;
    case 'd':
      return val * 24 * 60 * 60 * 1000;
    default:
      return 0;
  }
};

// Get token from model, save refresh token in DB, create cookie and send response
const sendTokenResponse = async (user, statusCode, res) => {
  // Create token
  const accessToken = user.getSignedJwtToken();
  const refreshToken = jwt.sign(
    { id: user._id },
    process.env.JWT_REFRESH_SECRET,
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRATION,
    }
  );

  const isProd = process.env.NODE_ENV === 'production';
  const sameSite = process.env.COOKIE_SAMESITE || (isProd ? 'none' : 'lax');
  const domain = process.env.COOKIE_DOMAIN || undefined;
  const refreshCookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/',
    ...(domain ? { domain } : {}),
    expires: new Date(Date.now() + getExpiryMs(process.env.JWT_REFRESH_EXPIRATION)),
  };
  const accessCookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite,
    path: '/',
    ...(domain ? { domain } : {}),
    expires: new Date(Date.now() + getExpiryMs(process.env.JWT_ACCESS_EXPIRATION)),
  };

  // Save hashed refresh token to DB
  const hashedToken = RefreshToken.hashToken(refreshToken);
  await RefreshToken.create({
    user: user._id,
    token: hashedToken,
    expiresAt: refreshCookieOptions.expires,
  });

  res
    .status(statusCode)
    .cookie('token', accessToken, accessCookieOptions)
    .cookie('refreshToken', refreshToken, refreshCookieOptions)
    .json({
      success: true,
      accessToken,
    });
};
