const Joi = require('joi');

exports.registerSchema = Joi.object({
  name: Joi.string().min(2).max(50).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
});

exports.loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

exports.resendSchema = Joi.object({
  email: Joi.string().email().required(),
});

exports.googleSchema = Joi.object({
  idToken: Joi.string().required(),
});

exports.revokeSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

// New schemas
exports.forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required(),
});

exports.resetPasswordSchema = Joi.object({
  password: Joi.string().min(6).required(),
});

exports.updateDetailsSchema = Joi.object({
  name: Joi.string().min(2).max(50).optional(),
  email: Joi.string().email().optional(),
});

exports.updatePasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: Joi.string().min(6).required(),
});
