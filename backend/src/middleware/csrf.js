'use strict';
/**
 * Chống CSRF theo kiểu "double submit" có ký số:
 * - GET /api/auth/csrf trả mã CSRF trong JSON và đặt cùng mã đó vào cookie httpOnly.
 * - Mọi yêu cầu thay đổi dữ liệu (POST/PUT/PATCH/DELETE) phải gửi header X-CSRF-Token trùng với cookie.
 * Trang web lạ không đọc được mã này nên không thể giả mạo thao tác thay người dùng.
 */
const crypto = require('crypto');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function sign(raw) {
  return crypto.createHmac('sha256', `${config.auth.jwtSecret}:csrf`).update(raw).digest('base64url');
}

function createToken() {
  const raw = crypto.randomBytes(24).toString('base64url');
  return `${raw}.${sign(raw)}`;
}

function isValidToken(token) {
  if (typeof token !== 'string' || token.length > 200) return false;
  const [raw, signature] = token.split('.');
  if (!raw || !signature) return false;
  const expected = Buffer.from(sign(raw));
  const given = Buffer.from(signature);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

function issueCsrfToken(req, res) {
  const existing = req.cookies && req.cookies[config.auth.csrfCookieName];
  const token = isValidToken(existing) ? existing : createToken();
  res.cookie(config.auth.csrfCookieName, token, {
    httpOnly: true,
    secure: config.auth.cookieSecure,
    sameSite: config.auth.cookieSameSite,
    path: '/',
    maxAge: 24 * 3600 * 1000,
  });
  return token;
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const header = req.get('x-csrf-token');
  const cookie = req.cookies && req.cookies[config.auth.csrfCookieName];
  if (!header || !cookie || header !== cookie || !isValidToken(cookie)) {
    return next(new ApiError(403, 'Phiên làm việc đã hết hạn, vui lòng tải lại trang và thử lại', 'CSRF_INVALID'));
  }
  return next();
}

module.exports = { csrfProtection, issueCsrfToken, isValidToken, createToken };
