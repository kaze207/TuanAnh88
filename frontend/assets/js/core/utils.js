// Hàm tiện ích dùng chung. Mọi dữ liệu người dùng đưa vào HTML đều phải qua escapeHtml để chống XSS.
import { API_BASE } from './config.js';

const HTML_ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (c) => HTML_ESCAPE[c]);
}

/** Chỉ cho phép đường dẫn nội bộ hoặc http(s) trong thuộc tính src/href */
export function safeUrl(url, fallback = '') {
  if (typeof url !== 'string' || !url) return fallback;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    const u = new URL(url);
    return ['http:', 'https:'].includes(u.protocol) ? url : fallback;
  } catch (err) {
    return fallback;
  }
}

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const numberFmt = new Intl.NumberFormat('vi-VN');
export const formatNumber = (n) => (n === null || n === undefined || Number.isNaN(Number(n)) ? '' : numberFmt.format(Number(n)));

/** 915000000 -> "915 triệu"; 1250000000 -> "1 tỷ 250 triệu" */
export function formatPrice(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 'Liên hệ';
  const ty = Math.floor(n / 1e9);
  const trieu = Math.round((n % 1e9) / 1e6);
  if (ty > 0) return trieu > 0 ? `${ty} tỷ ${trieu} triệu` : `${ty} tỷ`;
  if (n >= 1e6) return `${formatNumber(Math.round(n / 1e6))} triệu`;
  return `${formatNumber(n)} đồng`;
}

export const formatMoney = (n) => `${formatNumber(Math.round(Number(n) || 0))} đồng`;
export const formatKm = (n) => `${formatNumber(n)} km`;

const TZ = 'Asia/Ho_Chi_Minh';
export function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function formatDateTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function timeAgo(value) {
  if (!value) return '';
  const diff = (Date.now() - new Date(value).getTime()) / 1000;
  if (diff < 60) return 'vừa xong';
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} ngày trước`;
  return formatDate(value);
}

export function debounce(fn, wait = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export function getQuery() {
  return Object.fromEntries(new URLSearchParams(window.location.search).entries());
}

export function setQuery(params, { replace = true } = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.set(k, v);
  });
  const url = `${window.location.pathname}${sp.toString() ? `?${sp}` : ''}`;
  if (replace) window.history.replaceState(null, '', url);
  else window.history.pushState(null, '', url);
}

export function slugify(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'xe';
}

// Đường dẫn thân thiện /xe/ten-xe-12 do backend dựng sẵn thẻ meta; khi frontend đặt ở máy chủ khác thì dùng trang tĩnh
export const carUrl = (car) => (API_BASE ? `/car-detail.html?id=${car.id}` : `/xe/${slugify(car.title)}-${car.id}`);

export function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
}

export function avatarHtml(name, url, size = '') {
  const src = safeUrl(url);
  return `<span class="avatar ${size}">${src ? `<img src="${escapeHtml(src)}" alt="">` : escapeHtml(initials(name))}</span>`;
}

export const CAR_STATUS = {
  DRAFT: { label: 'Bản nháp', cls: '' },
  PENDING: { label: 'Chờ duyệt', cls: 'warning' },
  APPROVED: { label: 'Đang hiển thị', cls: 'success' },
  REJECTED: { label: 'Bị từ chối', cls: 'danger' },
  HIDDEN: { label: 'Đang ẩn', cls: '' },
  SOLD: { label: 'Đã bán', cls: 'info' },
};
export const APPOINTMENT_STATUS = {
  PENDING: { label: 'Chờ xác nhận', cls: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận', cls: 'success' },
  CANCELLED: { label: 'Đã hủy', cls: 'danger' },
  COMPLETED: { label: 'Đã hoàn thành', cls: 'info' },
};
export const TRANSACTION_STATUS = {
  PENDING: { label: 'Chờ người mua xác nhận', cls: 'warning' },
  COMPLETED: { label: 'Đã hoàn thành', cls: 'success' },
  CANCELLED: { label: 'Đã hủy', cls: 'danger' },
};
export const REPORT_STATUS = {
  PENDING: { label: 'Chờ xử lý', cls: 'warning' },
  PROCESSING: { label: 'Đang xử lý', cls: 'info' },
  RESOLVED: { label: 'Đã xử lý', cls: 'success' },
  REJECTED: { label: 'Không chấp nhận', cls: 'danger' },
};
export const REPORT_REASONS = {
  FRAUD: 'Có dấu hiệu lừa đảo',
  WRONG_INFO: 'Thông tin sai sự thật',
  ALREADY_SOLD: 'Xe đã bán nhưng vẫn đăng',
  DUPLICATE: 'Tin đăng trùng lặp',
  SPAM: 'Rao vặt, quảng cáo không liên quan',
  OFFENSIVE: 'Nội dung phản cảm',
  OTHER: 'Lý do khác',
};
export const ROLE_LABELS = { ADMIN: 'Quản trị viên', STAFF: 'Nhân viên', SELLER: 'Showroom TUAN ANH 88', CUSTOMER: 'Khách hàng' };
export const ORIGIN_LABELS = { DOMESTIC: 'Lắp ráp trong nước', IMPORTED: 'Nhập khẩu' };

export function statusBadge(map, status) {
  const s = map[status] || { label: status, cls: '' };
  return `<span class="badge ${s.cls}">${escapeHtml(s.label)}</span>`;
}

/** Hiện lỗi dưới từng ô nhập theo danh sách lỗi từ máy chủ */
export function showFieldErrors(form, details = []) {
  qsa('.error-text[data-for]', form).forEach((el) => el.remove());
  qsa('[aria-invalid="true"]', form).forEach((el) => el.removeAttribute('aria-invalid'));
  details.forEach((d) => {
    const input = form.elements.namedItem(d.field);
    if (!input || !input.closest) return;
    input.setAttribute('aria-invalid', 'true');
    const wrap = input.closest('.field') || input.parentElement;
    const msg = document.createElement('div');
    msg.className = 'error-text';
    msg.dataset.for = d.field;
    msg.textContent = d.message;
    wrap.appendChild(msg);
  });
  const first = details.length && form.elements.namedItem(details[0].field);
  if (first && first.focus) first.focus();
}

export function formToObject(form) {
  const data = {};
  new FormData(form).forEach((value, key) => {
    if (typeof value === 'string') data[key] = value.trim();
  });
  return data;
}
