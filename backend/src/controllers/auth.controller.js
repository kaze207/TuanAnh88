'use strict';
const authService = require('../services/auth.service');
const { setAuthCookie, clearAuthCookie } = require('../middleware/auth');
const { issueCsrfToken } = require('../middleware/csrf');
const { clientInfo } = require('../utils/http');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

exports.csrf = (req, res) => {
  res.set('Cache-Control', 'no-store');
  ok(res, { csrfToken: issueCsrfToken(req, res) });
};

exports.me = (req, res) => {
  res.set('Cache-Control', 'no-store');
  ok(res, { user: authService.toPublicUser(req.user) });
};

exports.register = async (req, res) => {
  const user = await authService.register(req.valid.body, clientInfo(req));
  setAuthCookie(res, user);
  ok(res, { user: authService.toPublicUser(user) }, 201);
};

exports.login = async (req, res) => {
  const user = await authService.login(req.valid.body, clientInfo(req));
  setAuthCookie(res, user);
  ok(res, { user: authService.toPublicUser(user) });
};

exports.logout = async (req, res) => {
  await authService.logout(req.user && req.user.id, clientInfo(req));
  clearAuthCookie(res);
  ok(res, { loggedOut: true });
};

exports.changePassword = async (req, res) => {
  const user = await authService.changePassword(req.user.id, req.valid.body, clientInfo(req));
  // Đổi mật khẩu làm mọi phiên cũ mất hiệu lực; cấp lại cookie mới cho phiên hiện tại
  setAuthCookie(res, user);
  ok(res, { changed: true });
};

exports.forgotPassword = async (req, res) => {
  const { devResetUrl } = await authService.forgotPassword(req.valid.body.email, clientInfo(req));
  ok(res, {
    message: 'Nếu email đã đăng ký, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư.',
    ...(devResetUrl ? { devResetUrl } : {}),
  });
};

exports.resetPassword = async (req, res) => {
  await authService.resetPassword(req.valid.body, clientInfo(req));
  clearAuthCookie(res);
  ok(res, { reset: true });
};
