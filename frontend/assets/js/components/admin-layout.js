// Khung khu vực quản trị. Máy chủ đã chặn người dùng thường từ trước (trả trang 403);
// lớp kiểm tra này ở trình duyệt chỉ để hiển thị menu đúng theo quyền.
import { escapeHtml, avatarHtml, ROLE_LABELS } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { getCurrentUser, hasPermission, loginUrl, logout } from '../core/auth.js';
import { renderHeader } from './header.js';
import { watchTables } from './page.js';

const MENU = [
  ['dashboard', '/admin/index.html', 'chart', 'Tổng quan', ['dashboard.view']],
  ['cars', '/admin/cars.html', 'car', 'Duyệt tin đăng', ['car.moderate']],
  ['users', '/admin/users.html', 'users', 'Tài khoản', ['user.view']],
  ['roles', '/admin/roles.html', 'key', 'Phân quyền', ['role.assign']],
  ['categories', '/admin/categories.html', 'layers', 'Danh mục xe', ['category.manage']],
  ['reports', '/admin/reports.html', 'flag', 'Báo cáo vi phạm', ['report.view']],
  ['transactions', '/admin/transactions.html', 'handshake', 'Giao dịch', ['transaction.view']],
  ['reviews', '/admin/reviews.html', 'star', 'Đánh giá', ['review.moderate']],
  ['logs', '/admin/logs.html', 'activity', 'Nhật ký hệ thống', ['log.view', 'car.moderate']],
];

export async function initAdmin({ active, title, subtitle = '', permission = null, actionsHtml = '' }) {
  const user = await getCurrentUser();
  if (!user) {
    window.location.replace(loginUrl());
    return new Promise(() => {});
  }
  if (!user.isAdminArea) {
    window.location.replace('/403.html');
    return new Promise(() => {});
  }
  document.body.classList.add('admin-area');
  renderHeader(user, '');
  watchTables();
  const allowed = MENU.filter((m) => m[4].some((p) => hasPermission(user, p)));
  const shell = document.getElementById('main');
  shell.classList.add('container');
  const canView = !permission || [].concat(permission).some((p) => hasPermission(user, p));
  shell.innerHTML = `
    <div class="dash">
      <aside class="dash-side" id="dash-side" aria-label="Điều hướng quản trị">
        <div class="who">${avatarHtml(user.fullName, user.avatarUrl)}<div class="grow"><div class="name truncate">${escapeHtml(user.fullName)}</div>
          <div class="role">${escapeHtml(user.roles.map((r) => ROLE_LABELS[r] || r).join(', '))}</div></div></div>
        <div class="group-label">Quản trị</div>
        ${allowed.map(([key, href, ic, label]) => `<a href="${href}" class="${key === active ? 'active' : ''}">${icon(ic)}${label}</a>`).join('')}
        <div class="group-label">Khác</div>
        <a href="/">${icon('home')}Xem trang người dùng</a>
        <a href="#" data-logout>${icon('logout')}Đăng xuất</a>
      </aside>
      <section class="dash-main">
        <button type="button" class="btn secondary sm dash-toggle">${icon('menu')}Menu quản trị</button>
        <div class="page-head"><div class="row between"><div><h1>${escapeHtml(title)}</h1>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}</div><div class="row">${canView ? actionsHtml : ''}</div></div></div>
        <div id="admin-content">${canView ? '' : '<div class="alert warning">Tài khoản của bạn chưa được cấp quyền dùng chức năng này. Hãy liên hệ Admin để được phân quyền.</div>'}</div>
      </section>
    </div>`;
  shell.querySelector('.dash-toggle').addEventListener('click', () => shell.querySelector('.dash-side').classList.toggle('open'));
  shell.querySelector('[data-logout]').addEventListener('click', (e) => { e.preventDefault(); logout(); });
  if (!canView) return new Promise(() => {});
  return { user, main: document.getElementById('admin-content') };
}
