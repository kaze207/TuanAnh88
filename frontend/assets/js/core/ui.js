// Thành phần tương tác dùng chung: thông báo nhanh, hộp thoại, trạng thái nút, trạng thái trống/lỗi
import { escapeHtml } from './utils.js';
import { icon } from './icons.js';

let stack = null;
export function toast(message, type = 'info', timeout = 4000) {
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'toast-stack';
    stack.setAttribute('role', 'status');
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(type === 'success' ? 'check' : type === 'error' ? 'alert' : 'info')}<div>${escapeHtml(message)}</div>`;
  stack.appendChild(el);
  setTimeout(() => el.remove(), timeout);
}

export function toastError(err) {
  toast((err && err.message) || 'Đã có lỗi xảy ra', 'error', 6000);
}

/** Mở hộp thoại; trả về { root, close }. bodyHtml phải là HTML đã thoát ký tự. */
export function openModal({ title, bodyHtml, footerHtml = '', wide = false, onClose }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-header"><h2 id="modal-title">${escapeHtml(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>`;
  const previousFocus = document.activeElement;
  const close = () => {
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose();
    if (previousFocus && previousFocus.focus) previousFocus.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop || e.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(backdrop);
  const focusable = backdrop.querySelector('input, select, textarea, button:not([data-close])');
  (focusable || backdrop.querySelector('[data-close]')).focus();
  return { root: backdrop, close };
}

/**
 * Hộp xác nhận. Nếu có input thì trả về chuỗi người dùng nhập, bấm hủy thì trả về null.
 * input: { label, placeholder, required, minLength, multiline }
 */
export function confirmDialog({ title, message = '', confirmText = 'Đồng ý', cancelText = 'Hủy', danger = false, input = null }) {
  return new Promise((resolve) => {
    let done = false;
    const inputHtml = input ? `
      <div class="field mt-4">
        <label for="dlg-input" class="${input.required ? 'required' : ''}">${escapeHtml(input.label || 'Nội dung')}</label>
        ${input.multiline
          ? `<textarea id="dlg-input" class="textarea" maxlength="${input.maxLength || 500}" placeholder="${escapeHtml(input.placeholder || '')}"></textarea>`
          : `<input id="dlg-input" class="input" maxlength="${input.maxLength || 500}" placeholder="${escapeHtml(input.placeholder || '')}">`}
        <div class="error-text hidden" id="dlg-error"></div>
      </div>` : '';
    const modal = openModal({
      title,
      bodyHtml: `<p class="mb-0">${escapeHtml(message)}</p>${inputHtml}`,
      footerHtml: `<button type="button" class="btn secondary" data-close>${escapeHtml(cancelText)}</button>
        <button type="button" class="btn ${danger ? 'danger' : ''}" data-ok>${escapeHtml(confirmText)}</button>`,
      onClose: () => { if (!done) resolve(input ? null : false); },
    });
    modal.root.querySelector('[data-ok]').addEventListener('click', () => {
      if (input) {
        const value = modal.root.querySelector('#dlg-input').value.trim();
        const min = input.minLength || (input.required ? 1 : 0);
        if (value.length < min) {
          const err = modal.root.querySelector('#dlg-error');
          err.textContent = input.required && !value ? 'Vui lòng nhập nội dung' : `Cần ít nhất ${min} ký tự`;
          err.classList.remove('hidden');
          return;
        }
        done = true;
        modal.close();
        resolve(value);
      } else {
        done = true;
        modal.close();
        resolve(true);
      }
    });
  });
}

export function setBusy(button, busy, busyText) {
  if (!button) return;
  if (busy) {
    button.dataset.label = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span>${escapeHtml(busyText || 'Đang xử lý...')}`;
  } else {
    button.disabled = false;
    if (button.dataset.label) button.innerHTML = button.dataset.label;
  }
}

export function emptyState({ iconName = 'search', title, text = '', actionHtml = '' }) {
  return `<div class="empty">${icon(iconName)}<h3>${escapeHtml(title)}</h3>${text ? `<p>${escapeHtml(text)}</p>` : ''}${actionHtml}</div>`;
}

export function errorState(err, retryId = '') {
  const msg = (err && err.message) || 'Không tải được dữ liệu';
  return `<div class="empty">${icon('alert')}<h3>Không tải được dữ liệu</h3><p>${escapeHtml(msg)}</p>
    ${retryId ? `<button class="btn secondary" id="${escapeHtml(retryId)}">${icon('refresh')}Thử lại</button>` : ''}</div>`;
}

export function skeletonCards(count = 6) {
  return Array.from({ length: count }, () => '<div class="skeleton skeleton-card"></div>').join('');
}

export function skeletonRows(count = 5) {
  return `<div class="card-body">${Array.from({ length: count }, () => '<div class="skeleton skeleton-line"></div>').join('')}</div>`;
}

/** Vẽ thanh phân trang; onChange(page) được gọi khi chọn trang khác */
export function renderPagination(container, pagination, onChange) {
  if (!container) return;
  const { page, totalPages } = pagination || {};
  if (!totalPages || totalPages <= 1) { container.innerHTML = ''; return; }
  const pages = [];
  for (let i = 1; i <= totalPages; i += 1) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) pages.push(i);
    else if (pages[pages.length - 1] !== '...') pages.push('...');
  }
  container.innerHTML = `
    <button type="button" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''} aria-label="Trang trước">${icon('chevronLeft')}</button>
    ${pages.map((p) => (p === '...' ? '<span class="gap">…</span>'
      : `<button type="button" data-page="${p}" ${p === page ? 'aria-current="page"' : ''}>${p}</button>`)).join('')}
    <button type="button" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''} aria-label="Trang sau">${icon('chevronRight')}</button>`;
  container.onclick = (e) => {
    const btn = e.target.closest('button[data-page]');
    if (!btn || btn.disabled) return;
    const p = Number(btn.dataset.page);
    if (p >= 1 && p <= totalPages && p !== page) onChange(p);
  };
}

export function starsHtml(rating, max = 5) {
  const r = Math.round(Number(rating) || 0);
  return `<span class="stars" aria-label="${r} trên ${max} sao">${Array.from({ length: max }, (_, i) => icon('star', i < r ? 'on' : '')).join('')}</span>`;
}
