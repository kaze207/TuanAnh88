import { escapeHtml, safeUrl, avatarHtml, timeAgo, ROLE_LABELS } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { get, post } from '../core/api.js';
import { logout, hasPermission } from '../core/auth.js';
import { connectRealtime, onRealtime } from '../core/realtime.js';
import { toast } from '../core/ui.js';

const NAV = [
  { href: '/cars.html', label: 'Mua xe', key: 'cars' },
  { href: '/map.html', label: 'Bản đồ', key: 'map' },
  { href: '/market.html', label: 'Thị trường', key: 'market' },
  { href: '/loan.html', label: 'Tính trả góp', key: 'loan' },
  { href: '/compare.html', label: 'So sánh', key: 'compare' },
];

function accountLinks(user) {
  const links = [
    ['/account/profile.html', 'user', 'Hồ sơ cá nhân'],
    ['/account/favorites.html', 'heart', 'Xe yêu thích'],
    ['/account/appointments.html', 'calendar', 'Lịch hẹn xem xe'],
    ['/account/messages.html', 'message', 'Tin nhắn'],
    ['/account/transactions.html', 'handshake', 'Giao dịch mua'],
  ];
  if (user.isSeller) links.push(['/seller/index.html', 'car', 'Quản lý showroom']);
  if (user.isAdminArea) links.push(['/admin/index.html', 'shield', 'Trang quản trị']);
  return links;
}

function userMenuHtml(user) {
  return `
    <div class="menu-head">${escapeHtml(user.email)}<br>${escapeHtml(user.roles.map((r) => ROLE_LABELS[r] || r).join(', '))}</div>
    ${accountLinks(user).map(([href, ic, label]) => `<a href="${href}">${icon(ic)}${label}</a>`).join('')}
    <div class="divider"></div>
    <a href="/account/password.html">${icon('key')}Đổi mật khẩu</a>
    <button type="button" data-logout>${icon('logout')}Đăng xuất</button>`;
}

export function renderHeader(user, active = '') {
  const header = document.getElementById('site-header');
  if (!header) return;
  if (header.classList.contains('mb-header')) {
    if (user) {
      const link = header.querySelector('#mb-account-link');
      const label = header.querySelector('#mb-account-label');
      if (link) link.href = user.isAdminArea ? '/admin/index.html' : '/account/profile.html';
      if (label) label.textContent = user.fullName;
      startBadges(user);
    }
    return;
  }

  header.className = 'site-header';
  const actions = user ? `
      ${user.isSeller ? `<a class="btn sm post-btn" href="/seller/cars.html">${icon('car')}<span>Quản lý xe</span></a>` : ''}
      <a class="icon-btn msg-link" href="/account/messages.html" aria-label="Tin nhắn" title="Tin nhắn">${icon('message')}<span class="dot-count hidden" data-badge="messages"></span></a>
      <div class="dropdown" data-dropdown="notif">
        <button type="button" class="icon-btn" aria-label="Thông báo" title="Thông báo" aria-haspopup="true" aria-expanded="false">${icon('bell')}<span class="dot-count hidden" data-badge="notifications"></span></button>
        <div class="dropdown-menu notif-menu" role="menu"><div class="menu-head">Đang tải thông báo...</div></div>
      </div>
      <div class="dropdown" data-dropdown="user">
        <button type="button" class="user-btn" aria-haspopup="true" aria-expanded="false">${avatarHtml(user.fullName, user.avatarUrl, 'sm')}<span class="name truncate">${escapeHtml(user.fullName)}</span>${icon('chevronDown')}</button>
        <div class="dropdown-menu" role="menu">${userMenuHtml(user)}</div>
      </div>`
    : `<a class="btn ghost sm" href="/login.html">Đăng nhập</a><a class="btn sm" href="/register.html">Đăng ký</a>`;

  header.innerHTML = `
    <a class="skip-link" href="#main">Bỏ qua thanh điều hướng</a>
    <div class="container inner">
      <button type="button" class="icon-btn menu-toggle" aria-label="Mở menu">${icon('menu')}</button>
      <a class="logo" href="/" aria-label="TUAN ANH 88 - Trang chủ"><img class="logo-img" src="/assets/logo/logo-tuananh88.png" alt="TUAN ANH 88"><span class="logo-text">TUAN ANH 88</span></a>
      <nav class="main-nav" aria-label="Điều hướng chính">
        ${NAV.map((n) => `<a href="${n.href}" class="${n.key === active ? 'active' : ''}">${n.label}</a>`).join('')}
      </nav>
      <form class="header-search" action="/cars.html" role="search">
        ${icon('search')}<input class="input" type="search" name="q" placeholder="Tìm hãng, dòng xe, năm..." aria-label="Tìm xe" maxlength="100">
      </form>
      <div class="header-actions">${actions}</div>
    </div>
    <div class="mobile-drawer" aria-hidden="true">
      <div class="backdrop" data-close-drawer></div>
      <div class="panel">
        <div class="row between mb-4"><a class="logo" href="/"><img class="logo-img" src="/assets/logo/logo-tuananh88.png" alt="TUAN ANH 88">TUAN ANH 88</a>
          <button type="button" class="icon-btn" data-close-drawer aria-label="Đóng menu">${icon('x')}</button></div>
        <form action="/cars.html" class="mb-4" role="search"><input class="input" type="search" name="q" placeholder="Tìm xe..." aria-label="Tìm xe"></form>
        <a href="/">${icon('home')}Trang chủ</a>
        ${NAV.map((n) => `<a href="${n.href}">${icon(n.key === 'cars' ? 'car' : n.key === 'map' ? 'map' : n.key === 'market' ? 'chart' : n.key === 'loan' ? 'calculator' : 'scale')}${n.label}</a>`).join('')}
        ${user ? `<div class="group-label">Tài khoản</div>${accountLinks(user).map(([href, ic, label]) => `<a href="${href}">${icon(ic)}${label}</a>`).join('')}
          <a href="#" data-logout>${icon('logout')}Đăng xuất</a>`
    : `<div class="group-label">Tài khoản</div><a href="/login.html">${icon('user')}Đăng nhập</a><a href="/register.html">${icon('plus')}Đăng ký</a>`}
      </div>
    </div>`;

  const drawer = header.querySelector('.mobile-drawer');
  header.querySelector('.menu-toggle').addEventListener('click', () => { drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); });
  header.querySelectorAll('[data-close-drawer]').forEach((el) => el.addEventListener('click', () => { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); }));

  header.querySelectorAll('.dropdown').forEach((dd) => {
    const btn = dd.querySelector('button');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !dd.classList.contains('open');
      header.querySelectorAll('.dropdown.open').forEach((x) => x.classList.remove('open'));
      dd.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      if (open && dd.dataset.dropdown === 'notif') loadNotifications(dd);
    });
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.dropdown')) header.querySelectorAll('.dropdown.open').forEach((x) => x.classList.remove('open'));
  });
  header.querySelectorAll('[data-logout]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); logout(); }));

  if (user) startBadges(user);
}

function setBadge(name, count) {
  document.querySelectorAll(`[data-badge="${name}"]`).forEach((el) => {
    el.textContent = count > 99 ? '99+' : String(count);
    el.classList.toggle('hidden', !count);
  });
}

let badgeTimer = null;
async function refreshBadges() {
  try {
    const b = await get('/users/me/badges');
    setBadge('notifications', b.notifications);
    setBadge('messages', b.messages);
    document.dispatchEvent(new CustomEvent('badges:update', { detail: b }));
  } catch (err) {
    // Bỏ qua lỗi mạng tạm thời khi làm mới số thông báo
  }
}

function startBadges(user) {
  refreshBadges();
  clearInterval(badgeTimer);
  badgeTimer = setInterval(refreshBadges, 60000);
  connectRealtime();
  onRealtime('notification:new', (n) => {
    refreshBadges();
    toast(n.title, 'info');
  });
  onRealtime('message:new', (m) => {
    if (m.senderId !== user.id) refreshBadges();
  });
  onRealtime('message:read', () => refreshBadges());
}

async function loadNotifications(dd) {
  const menu = dd.querySelector('.dropdown-menu');
  try {
    const data = await get('/notifications', { pageSize: 8 });
    if (!data.items.length) {
      menu.innerHTML = '<div class="menu-head">Bạn chưa có thông báo nào.</div>';
      return;
    }
    menu.innerHTML = `
      <div class="row between" style="padding: 4px 8px"><strong>Thông báo</strong><button type="button" class="btn ghost sm" data-read-all style="width:auto">Đã đọc tất cả</button></div>
      ${data.items.map((n) => `
        <a class="notif-item ${n.isRead ? '' : 'unread'}" href="${escapeHtml(safeUrl(n.linkUrl, '/account/notifications.html'))}" data-notif="${n.id}">
          <div class="t">${escapeHtml(n.title)}</div>${n.content ? `<div class="c clamp-2">${escapeHtml(n.content)}</div>` : ''}<div class="d">${escapeHtml(timeAgo(n.createdAt))}</div>
        </a>`).join('')}
      <div class="divider"></div><a href="/account/notifications.html">Xem tất cả thông báo</a>`;
    menu.querySelector('[data-read-all]').addEventListener('click', async (e) => {
      e.stopPropagation();
      await post('/notifications/read-all');
      menu.querySelectorAll('.unread').forEach((x) => x.classList.remove('unread'));
      setBadge('notifications', 0);
    });
    menu.querySelectorAll('[data-notif]').forEach((a) => a.addEventListener('click', () => {
      post(`/notifications/${a.dataset.notif}/read`).catch(() => {});
    }));
  } catch (err) {
    menu.innerHTML = `<div class="menu-head">${escapeHtml(err.message)}</div>`;
  }
}

export { hasPermission };
