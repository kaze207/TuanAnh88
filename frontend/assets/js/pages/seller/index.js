import { initDashboard } from '../../components/dashboard-layout.js';
import { get } from '../../core/api.js';
import { escapeHtml, formatNumber, formatDateTime, safeUrl, CAR_STATUS } from '../../core/utils.js';
import { errorState } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

(async () => {
  const { main } = await initDashboard({
    active: 'seller-home', title: 'Tổng quan bán hàng', subtitle: 'Theo dõi tin đăng, lượt quan tâm và lịch hẹn.',
    actionsHtml: `<a class="btn" href="/seller/car-form.html">${icon('plus')}Thêm xe</a>`,
  });
  try {
    const [cars, appts, txs] = await Promise.all([
      get('/cars/mine', { pageSize: 50 }),
      get('/appointments', { role: 'seller', status: 'PENDING', pageSize: 5 }),
      get('/transactions', { role: 'seller', pageSize: 5 }),
    ]);
    const sum = (k) => cars.items.reduce((s, c) => s + (Number(c[k]) || 0), 0);
    const counts = cars.statusCounts;
    main.innerHTML = `
      <div class="stat-grid">
        <a class="stat" href="/seller/cars.html?status=APPROVED"><div class="label">Tin đang hiển thị</div><div class="value">${counts.APPROVED || 0}</div></a>
        <a class="stat ${counts.PENDING ? 'attention' : ''}" href="/seller/cars.html?status=PENDING"><div class="label">Tin chờ duyệt</div><div class="value">${counts.PENDING || 0}</div></a>
        <a class="stat ${counts.REJECTED ? 'attention' : ''}" href="/seller/cars.html?status=REJECTED"><div class="label">Tin bị từ chối</div><div class="value">${counts.REJECTED || 0}</div></a>
        <a class="stat" href="/seller/cars.html?status=SOLD"><div class="label">Xe đã bán</div><div class="value">${counts.SOLD || 0}</div></a>
        <div class="stat"><div class="label">Tổng lượt xem</div><div class="value">${formatNumber(sum('viewCount'))}</div></div>
        <div class="stat"><div class="label">Lượt lưu yêu thích</div><div class="value">${formatNumber(sum('favoriteCount'))}</div></div>
        <div class="stat"><div class="label">Cuộc trò chuyện</div><div class="value">${formatNumber(sum('conversationCount'))}</div></div>
        <a class="stat ${appts.pagination.total ? 'attention' : ''}" href="/seller/appointments.html"><div class="label">Lịch hẹn chờ xác nhận</div><div class="value">${appts.pagination.total}</div></a>
      </div>
      <div class="charts-grid mt-6">
        <div class="card"><div class="card-header"><h2>Lịch hẹn cần xử lý</h2><a href="/seller/appointments.html">Xem tất cả</a></div>
          ${appts.items.length ? appts.items.map((a) => `<div class="list-card"><div class="content"><h3>${escapeHtml(a.carTitle)}</h3><div class="meta"><span>${icon('clock')}${escapeHtml(formatDateTime(a.scheduledAt))}</span><span>${icon('user')}${escapeHtml(a.buyerName)}</span></div></div><a class="btn sm" href="/seller/appointments.html">Xử lý</a></div>`).join('') : '<div class="card-body muted">Không có lịch hẹn chờ xác nhận.</div>'}</div>
        <div class="card"><div class="card-header"><h2>Tin được quan tâm nhiều</h2><a href="/seller/cars.html">Quản lý xe</a></div>
          ${[...cars.items].sort((a, b) => b.viewCount - a.viewCount).slice(0, 5).map((c) => `<div class="list-card"><img class="media" src="${escapeHtml(safeUrl(c.thumbnailUrl, '/assets/img/car-placeholder.svg'))}" alt=""><div class="content"><h3 class="clamp-2">${escapeHtml(c.title)}</h3>
            <div class="meta"><span>${icon('eye')}${c.viewCount}</span><span>${icon('heart')}${c.favoriteCount}</span><span>${icon('calendar')}${c.appointmentCount}</span><span>${icon('message')}${c.conversationCount}</span></div></div>
            <span class="badge ${CAR_STATUS[c.status].cls}">${CAR_STATUS[c.status].label}</span></div>`).join('') || '<div class="card-body muted">Showroom chưa có xe nào. <a href="/seller/car-form.html">Thêm xe đầu tiên</a></div>'}</div>
      </div>
      <div class="card mt-6"><div class="card-header"><h2>Giao dịch gần đây</h2><a href="/seller/transactions.html">Xem tất cả</a></div>
        ${txs.items.length ? txs.items.map((t) => `<div class="list-card"><div class="content"><h3>${escapeHtml(t.carTitle)}</h3><div class="meta"><span>${icon('user')}${escapeHtml(t.buyerName)}</span><span>${icon('clock')}${escapeHtml(formatDateTime(t.createdAt))}</span></div></div><span class="badge ${t.status === 'COMPLETED' ? 'success' : t.status === 'PENDING' ? 'warning' : 'danger'}">${t.status === 'COMPLETED' ? 'Hoàn thành' : t.status === 'PENDING' ? 'Chờ người mua xác nhận' : 'Đã hủy'}</span></div>`).join('') : '<div class="card-body muted">Chưa có giao dịch.</div>'}</div>`;
  } catch (err) {
    main.innerHTML = errorState(err);
  }
})();
