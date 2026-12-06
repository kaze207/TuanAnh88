'use strict';
/**
 * Chặn truy cập trang HTML ngay từ máy chủ (lớp bảo vệ giao diện):
 * - /admin/*   : chỉ tài khoản có quyền admin.access (Admin, Nhân viên). Người dùng thường nhận trang 403.
 * - /account/* : phải đăng nhập.
 * - /seller/*  : phải đăng nhập và là tài khoản showroom TUAN ANH 88 (người bán duy nhất).
 *                Khách hàng, kể cả Admin, nhận trang 403: website không có đường để khách thành người bán.
 * API vẫn kiểm tra quyền riêng ở từng đường dẫn, đây chỉ là lớp bảo vệ thứ hai.
 */
const path = require('path');
const { config } = require('../config/env');
const { PERMISSIONS } = require('../config/constants');

function loginRedirect(req, res) {
  const next = encodeURIComponent(req.originalUrl);
  return res.redirect(302, `/login.html?next=${next}`);
}

function isHtmlRequest(req) {
  const ext = path.extname(req.path);
  return ext === '' || ext === '.html';
}

function guardAdmin(req, res, next) {
  if (!isHtmlRequest(req)) return next();
  if (!req.user) return loginRedirect(req, res);
  if (!req.user.permissions.has(PERMISSIONS.ADMIN_ACCESS)) {
    res.set('Cache-Control', 'no-store');
    return res.status(403).sendFile(path.join(config.frontendDir, '403.html'));
  }
  res.set('Cache-Control', 'no-store');
  return next();
}

function guardAccount(req, res, next) {
  if (!isHtmlRequest(req)) return next();
  if (!req.user) return loginRedirect(req, res);
  res.set('Cache-Control', 'no-store');
  return next();
}

function guardSeller(req, res, next) {
  if (!isHtmlRequest(req)) return next();
  if (!req.user) return loginRedirect(req, res);
  if (!req.user.permissions.has(PERMISSIONS.CAR_CREATE)) {
    res.set('Cache-Control', 'no-store');
    return res.status(403).sendFile(path.join(config.frontendDir, '403.html'));
  }
  res.set('Cache-Control', 'no-store');
  return next();
}

module.exports = { guardAdmin, guardAccount, guardSeller };
