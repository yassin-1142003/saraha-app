const Joi = require('joi');

exports.messageSchema = Joi.object({
  text: Joi.string().min(1).max(500).required(),
});
