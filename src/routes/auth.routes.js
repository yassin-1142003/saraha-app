const express = require('express');
const router = express.Router();
const {
  register,
  login,
  refreshToken,
  getMe,
  forgotPassword,
  resetPassword,
  updateDetails,
  updatePassword,
  logout,
  verifyEmail,
  resendVerification,
  googleLogin,
  logoutAll,
  revokeToken,
} = require('../controllers/auth.controller');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');
const rateLimit = require('../middleware/rateLimit');
const {
  registerSchema,
  loginSchema,
  resendSchema,
  googleSchema,
  revokeSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  updateDetailsSchema,
  updatePasswordSchema,
} = require('../validation/auth.validation');

// Public routes
router.post('/register', rateLimit({ max: 5, windowMs: 60 * 1000 }), validate(registerSchema), register);
router.post('/resendotp', validate(resendSchema), resendVerification);
router.post('/google', validate(googleSchema), googleLogin);
router.post('/login', rateLimit({ max: 10, windowMs: 60 * 1000 }), validate(loginSchema), login);
router.post('/refresh', refreshToken);
router.get('/verifyemail/:verificationToken', verifyEmail);
router.post('/forgotpassword', rateLimit({ max: 3, windowMs: 60 * 1000 }), validate(forgotPasswordSchema), forgotPassword);
router.put('/resetpassword/:resettoken', validate(resetPasswordSchema), resetPassword);

// Protected routes
router.use(protect);
router.get('/me', getMe);
router.put('/updatedetails', validate(updateDetailsSchema), updateDetails);
router.put('/updatepassword', validate(updatePasswordSchema), updatePassword);
router.get('/logout', logout);
router.get('/logoutall', logoutAll);
router.post('/revoke', validate(revokeSchema), revokeToken);

module.exports = router;

