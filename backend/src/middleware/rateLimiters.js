'use strict';
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { config } = require('../config/env');

function limiter({ windowMs, limit, message, keyByUser = false }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.isTest,
    keyGenerator: (req) => (keyByUser && req.user ? `u:${req.user.id}` : ipKeyGenerator(req.ip || '')),
    handler: (req, res) => {
      res.status(429).json({ success: false, error: { code: 'TOO_MANY_REQUESTS', message } });
    },
  });
}

module.exports = {
  apiLimiter: limiter({ windowMs: 60 * 1000, limit: 300, message: 'Bạn gửi quá nhiều yêu cầu, vui lòng chờ một phút' }),
  loginLimiter: limiter({ windowMs: 15 * 60 * 1000, limit: 10, message: 'Đăng nhập sai quá nhiều lần, vui lòng thử lại sau 15 phút' }),
  registerLimiter: limiter({ windowMs: 60 * 60 * 1000, limit: 10, message: 'Bạn đã đăng ký quá nhiều lần, vui lòng thử lại sau' }),
  passwordLimiter: limiter({ windowMs: 60 * 60 * 1000, limit: 5, message: 'Bạn đã yêu cầu quá nhiều lần, vui lòng thử lại sau một giờ' }),
  messageLimiter: limiter({ windowMs: 60 * 1000, limit: 30, message: 'Bạn nhắn tin quá nhanh, vui lòng chậm lại', keyByUser: true }),
  writeLimiter: limiter({ windowMs: 60 * 1000, limit: 30, message: 'Bạn thao tác quá nhanh, vui lòng chậm lại', keyByUser: true }),
  chatbotLimiter: limiter({ windowMs: 60 * 1000, limit: 20, message: 'Bạn hỏi quá nhanh, vui lòng chờ một chút' }),
};
