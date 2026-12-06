// Trạng thái đăng nhập phía giao diện (máy chủ luôn kiểm tra lại quyền ở từng API)
import { get, post } from './api.js';

let userPromise = null;

export function getCurrentUser(force = false) {
  if (!userPromise || force) {
    userPromise = get('/auth/me').then((d) => d.user).catch(() => null);
  }
  return userPromise;
}

export function hasPermission(user, code) {
  return Boolean(user && user.permissions && user.permissions.includes(code));
}

export function loginUrl() {
  return `/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
}

/** Bắt buộc đăng nhập: chưa đăng nhập thì chuyển sang trang đăng nhập */
export async function requireLogin() {
  const user = await getCurrentUser();
  if (!user) {
    window.location.replace(loginUrl());
    return new Promise(() => {});
  }
  return user;
}

export async function logout() {
  try {
    await post('/auth/logout');
  } finally {
    window.location.href = '/';
  }
}

/** Chỉ chấp nhận chuyển hướng nội bộ sau khi đăng nhập (chống chuyển hướng tới trang lạ) */
export function safeNext(next, fallback = '/') {
  if (typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')) return next;
  return fallback;
}
