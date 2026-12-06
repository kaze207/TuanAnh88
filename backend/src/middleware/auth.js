'use strict';
const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');
const authService = require('../services/auth.service');

function parseDurationMs(text) {
  const m = /^(\d+)\s*([smhd])?$/i.exec(String(text).trim());
  if (!m) return 7 * 24 * 3600 * 1000;
  const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[(m[2] || 's').toLowerCase()];
  return Number(m[1]) * unit;
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: config.auth.cookieSecure,
    sameSite: config.auth.cookieSameSite,
    path: '/',
  };
}

function signToken(user) {
  return jwt.sign({ sub: String(user.id), tv: user.tokenVersion }, config.auth.jwtSecret, {
    expiresIn: config.auth.jwtExpiresIn,
    issuer: 'car-market',
  });
}

function setAuthCookie(res, user) {
  res.cookie(config.auth.cookieName, signToken(user), {
    ...cookieOptions(),
    maxAge: parseDurationMs(config.auth.jwtExpiresIn),
  });
}

function clearAuthCookie(res) {
  res.clearCookie(config.auth.cookieName, cookieOptions());
}

/**
 * Đọc cookie đăng nhập, kiểm tra chữ ký và tải lại người dùng từ cơ sở dữ liệu ở MỖI yêu cầu.
 * Nhờ vậy tài khoản vừa bị khóa, bị đổi quyền hoặc vừa đổi mật khẩu sẽ mất hiệu lực ngay lập tức.
 */
async function authenticate(req, res, next) {
  req.user = null;
  const token = req.cookies && req.cookies[config.auth.cookieName];
  if (!token) return next();
  let payload;
  try {
    payload = jwt.verify(token, config.auth.jwtSecret, { issuer: 'car-market' });
  } catch (err) {
    clearAuthCookie(res);
    return next();
  }
  try {
    const user = await authService.getAuthContext(Number(payload.sub));
    if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== payload.tv) {
      clearAuthCookie(res);
      return next();
    }
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireAuth(req, res, next) {
  if (!req.user) return next(ApiError.unauthorized());
  return next();
}

function hasPermission(user, code) {
  return Boolean(user && user.permissions && user.permissions.has(code));
}

/** Bắt buộc có TẤT CẢ các quyền được liệt kê */
function requirePermission(...codes) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!codes.every((code) => hasPermission(req.user, code))) {
      return next(ApiError.forbidden());
    }
    return next();
  };
}

/** Chỉ cần MỘT trong các quyền được liệt kê */
function requireAnyPermission(...codes) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!codes.some((code) => hasPermission(req.user, code))) {
      return next(ApiError.forbidden());
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireAuth,
  requirePermission,
  requireAnyPermission,
  hasPermission,
  setAuthCookie,
  clearAuthCookie,
  signToken,
  parseDurationMs,
};
