// src/utils/validators.js
const Joi = require('joi');

const chatMessageSchema = Joi.object({
    roomId: Joi.string().required(),
    message: Joi.string().max(1000).required(),
    type: Joi.string().valid('text', 'image', 'file').default('text')
});

const notificationSchema = Joi.object({
    title: Joi.string().required(),
    body: Joi.string().required(),
    type: Joi.string().valid('info', 'warning', 'error', 'success').default('info'),
    data: Joi.object().optional()
});

module.exports = {
    validateChatMessage: (data) => chatMessageSchema.validate(data),
    validateNotification: (data) => notificationSchema.validate(data)
};

