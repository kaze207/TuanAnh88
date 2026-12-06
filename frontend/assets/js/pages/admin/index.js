import { initAdmin } from '../../components/admin-layout.js';
import { columnChart, barList } from '../../components/chart.js';
import { actionLabel, entityLabel } from '../../components/action-labels.js';
import { get, post } from '../../core/api.js';
import { hasPermission } from '../../core/auth.js';
import { escapeHtml, qs, formatNumber, formatPrice, formatDateTime, timeAgo, CAR_STATUS } from '../../core/utils.js';
import { errorState, toast, toastError, confirmDialog } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

const monthLabel = (ym) => { const [y, m] = ym.split('-'); return `${Number(m)}/${y.slice(2)}`; };

(async () => {
  const ctx = await initAdmin({
    active: 'dashboard', title: 'Tổng quan quản trị', subtitle: 'Số liệu toàn hệ thống, cập nhật theo thời gian thực.', permission: 'dashboard.view',
    actionsHtml: `<button class="btn secondary sm hidden" id="btn-backup" type="button">${icon('database')}Sao lưu ngay</button>`,
  });
  const { user, main } = ctx;
  if (hasPermission(user, 'system.backup')) {
    const btn = qs('#btn-backup');
    btn.classList.remove('hidden');
    btn.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Sao lưu cơ sở dữ liệu', message: 'Tạo bản sao lưu đầy đủ vào thư mục BACKUP_DIR trên máy chạy SQL Server.', confirmText: 'Sao lưu' }))) return;
      try {
        const r = await post('/admin/backup');
        toast(`Đã sao lưu: ${r.file}`, 'success', 8000);
      } catch (err) {
        toastError(err);
      }
    });
  }
  try {
    const d = await get('/admin/dashboard');
    const t = d.totals;
    main.innerHTML = `
      <div class="stat-grid">
        <div class="stat"><div class="label">Tài khoản</div><div class="value">${formatNumber(t.totalUsers)}</div><div class="note">${t.newUsers30d} mới trong 30 ngày · ${t.lockedUsers} bị khóa</div></div>
        <div class="stat"><div class="label">Tin đang hiển thị</div><div class="value">${formatNumber(t.activeCars)}</div><div class="note">${formatNumber(t.totalViews)} lượt xem</div></div>
        <a class="stat ${t.pendingCars ? 'attention' : ''}" href="/admin/cars.html?status=PENDING"><div class="label">Tin chờ duyệt</div><div class="value">${t.pendingCars}</div><div class="note">Bấm để duyệt</div></a>
        <a class="stat ${t.openReports ? 'attention' : ''}" href="/admin/reports.html"><div class="label">Báo cáo cần xử lý</div><div class="value">${t.openReports}</div><div class="note">Chờ xử lý và đang xử lý</div></a>
        <div class="stat"><div class="label">Lịch hẹn đang mở</div><div class="value">${t.openAppointments}</div><div class="note">${t.messages30d} tin nhắn trong 30 ngày</div></div>
        <div class="stat"><div class="label">Giao dịch hoàn thành</div><div class="value">${t.completedTransactions}</div><div class="note">${t.pendingTransactions} đang chờ xác nhận</div></div>
        <div class="stat"><div class="label">Giá trị giao dịch</div><div class="value">${escapeHtml(formatPrice(t.transactionValue))}</div><div class="note">Tổng giá chốt đã hoàn thành</div></div>
        <div class="stat"><div class="label">Xe đã bán</div><div class="value">${t.soldCars}</div></div>
      </div>
      <div class="charts-grid mt-6">
        <div class="card"><div class="card-header"><h2>Tài khoản mới theo tháng</h2></div><div class="card-body"><div id="c-users"></div></div></div>
        <div class="card"><div class="card-header"><h2>Tin đăng mới theo tháng</h2></div><div class="card-body"><div id="c-cars"></div></div></div>
        <div class="card"><div class="card-header"><h2>Giao dịch hoàn thành theo tháng</h2></div><div class="card-body"><div id="c-tx"></div></div></div>
        <div class="card"><div class="card-header"><h2>Tin đăng theo trạng thái</h2></div><div class="card-body"><div id="c-status"></div></div></div>
        <div class="card"><div class="card-header"><h2>Hãng có nhiều tin nhất</h2></div><div class="card-body"><div id="c-brands"></div></div></div>
        <div class="card"><div class="card-header"><h2>Khu vực ở Hà Nội có nhiều tin nhất</h2></div><div class="card-body"><div id="c-provinces"></div></div></div>
      </div>
      <div class="charts-grid mt-6">
        <div class="card"><div class="card-header"><h2>Tin chờ duyệt lâu nhất</h2><a href="/admin/cars.html?status=PENDING">Duyệt tin</a></div>
          ${d.pendingCars.length ? d.pendingCars.map((c) => `<div class="list-card"><div class="content"><h3>${escapeHtml(c.title)}</h3><div class="meta"><span>${escapeHtml(c.sellerName)}</span><span class="price">${escapeHtml(formatPrice(c.price))}</span><span>Gửi ${escapeHtml(timeAgo(c.submittedAt))}</span></div></div></div>`).join('') : '<div class="card-body muted">Không có tin chờ duyệt.</div>'}</div>
        <div class="card"><div class="card-header"><h2>Hoạt động gần đây</h2><a href="/admin/logs.html">Xem nhật ký</a></div>
          <div class="card-body"><ul class="timeline">${d.recentActivity.map((a) => `<li><strong>${escapeHtml(actionLabel(a.action))}</strong> <span class="small muted">${escapeHtml(entityLabel(a.entityType, a.entityId))}</span><div class="small subtle">${escapeHtml(a.userName || 'Hệ thống')} · ${escapeHtml(formatDateTime(a.createdAt))}</div></li>`).join('') || '<li class="muted">Chưa có hoạt động.</li>'}</ul></div></div>
      </div>`;
    const labels = d.monthly.months.map(monthLabel);
    columnChart(qs('#c-users'), { labels, values: d.monthly.users, format: (v) => `${formatNumber(Math.round(v))} tài khoản` });
    columnChart(qs('#c-cars'), { labels, values: d.monthly.cars, format: (v) => `${formatNumber(Math.round(v))} tin` });
    columnChart(qs('#c-tx'), { labels, values: d.monthly.transactions, format: (v) => `${formatNumber(Math.round(v))} giao dịch` });
    barList(qs('#c-status'), { items: Object.keys(CAR_STATUS).map((s) => ({ label: CAR_STATUS[s].label, value: d.carsByStatus[s] || 0 })), format: (v) => `${v} tin` });
    barList(qs('#c-brands'), { items: d.topBrands.map((b) => ({ label: b.name, value: b.total })), format: (v) => `${v} tin` });
    barList(qs('#c-provinces'), { items: (d.topDistricts || []).map((b) => ({ label: b.name, value: b.total })), format: (v) => `${v} tin` });
  } catch (err) {
    main.innerHTML = errorState(err);
  }
})();
