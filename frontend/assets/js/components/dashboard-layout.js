// Khung trang có thanh bên cho khu vực Tài khoản (khách hàng) và Kênh người bán
import { escapeHtml, avatarHtml, ROLE_LABELS } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { initPage } from './page.js';

const ACCOUNT = [
  ['profile', '/account/profile.html', 'user', 'Hồ sơ cá nhân'],
  ['favorites', '/account/favorites.html', 'heart', 'Xe yêu thích'],
  ['appointments', '/account/appointments.html', 'calendar', 'Lịch hẹn xem xe'],
  ['messages', '/account/messages.html', 'message', 'Tin nhắn', 'messages'],
  ['transactions', '/account/transactions.html', 'handshake', 'Giao dịch mua'],
  ['notifications', '/account/notifications.html', 'bell', 'Thông báo', 'notifications'],
  ['reports', '/account/reports.html', 'flag', 'Báo cáo của tôi'],
  ['activity', '/account/activity.html', 'activity', 'Lịch sử hoạt động'],
  ['password', '/account/password.html', 'key', 'Đổi mật khẩu'],
];
const SELLER = [
  ['seller-home', '/seller/index.html', 'grid', 'Tổng quan bán hàng'],
  ['seller-cars', '/seller/cars.html', 'car', 'Xe của showroom'],
  ['seller-new', '/seller/car-form.html', 'plus', 'Thêm xe'],
  ['seller-appointments', '/seller/appointments.html', 'calendar', 'Lịch hẹn với khách'],
  ['seller-transactions', '/seller/transactions.html', 'handshake', 'Giao dịch bán'],
];

/**
 * Dựng khung trang: thanh bên + vùng nội dung. Trả về { user, main } để trang vẽ nội dung vào main.
 * area: 'account' | 'seller'
 */
export async function initDashboard({ active, title, subtitle = '', actionsHtml = '' }) {
  const user = await initPage({ auth: true });
  const shell = document.getElementById('main');
  const links = (list) => list.map(([key, href, ic, label, badge]) => `
    <a href="${href}" class="${key === active ? 'active' : ''}" ${key === active ? 'aria-current="page"' : ''}>${icon(ic)}${label}${badge ? `<span class="count hidden" data-badge="${badge}"></span>` : ''}</a>`).join('');
  shell.classList.add('container');
  shell.innerHTML = `
    <div class="dash">
      <aside class="dash-side" id="dash-side" aria-label="Điều hướng tài khoản">
        <div class="who">${avatarHtml(user.fullName, user.avatarUrl)}<div class="grow"><div class="name truncate">${escapeHtml(user.fullName)}</div>
          <div class="role">${escapeHtml(user.roles.map((r) => ROLE_LABELS[r] || r).join(', '))}</div></div></div>
        <div class="group-label">Tài khoản</div>${links(ACCOUNT)}
        ${user.isSeller ? `<div class="group-label">Quản lý showroom</div>${links(SELLER)}` : ''}
        ${user.isAdminArea ? `<div class="group-label">Quản trị</div><a href="/admin/index.html">${icon('shield')}Vào trang quản trị</a>` : ''}
      </aside>
      <section class="dash-main">
        <button type="button" class="btn secondary sm dash-toggle" aria-controls="dash-side">${icon('menu')}Mục tài khoản</button>
        <div class="page-head"><div class="row between"><div><h1>${escapeHtml(title)}</h1>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}</div><div class="row">${actionsHtml}</div></div></div>
        <div id="dash-content"></div>
      </section>
    </div>`;
  shell.querySelector('.dash-toggle').addEventListener('click', () => shell.querySelector('.dash-side').classList.toggle('open'));
  document.addEventListener('badges:update', (e) => {
    shell.querySelectorAll('.dash-side [data-badge]').forEach((el) => {
      const n = e.detail[el.dataset.badge] || 0;
      el.textContent = n;
      el.classList.toggle('hidden', !n);
    });
  });
  return { user, main: document.getElementById('dash-content') };
}
