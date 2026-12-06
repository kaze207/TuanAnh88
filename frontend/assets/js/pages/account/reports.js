import { initDashboard } from '../../components/dashboard-layout.js';
import { get } from '../../core/api.js';
import { escapeHtml, formatDateTime, REPORT_STATUS, statusBadge, carUrl } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, skeletonRows } from '../../core/ui.js';

(async () => {
  const { main } = await initDashboard({ active: 'reports', title: 'Báo cáo của tôi', subtitle: 'Theo dõi kết quả xử lý các báo cáo vi phạm bạn đã gửi.' });
  main.innerHTML = '<div class="card" id="r-list"></div><nav class="pagination" id="r-pages"></nav>';
  const list = main.querySelector('#r-list');
  async function load(page = 1) {
    list.innerHTML = skeletonRows(4);
    try {
      const data = await get('/reports/mine', { page, pageSize: 10 });
      list.innerHTML = data.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Mã</th><th>Đối tượng</th><th>Lý do</th><th>Ngày gửi</th><th>Trạng thái</th><th>Kết quả</th></tr></thead><tbody>
        ${data.items.map((r) => `<tr><td>${r.id}</td>
          <td>${r.targetType === 'CAR' ? `Tin: <a href="${escapeHtml(carUrl({ id: r.carId, title: r.carTitle }))}">${escapeHtml(r.carTitle)}</a>` : `Tài khoản: ${escapeHtml(r.reportedUserName)}`}</td>
          <td>${escapeHtml(r.reasonLabel)}${r.description ? `<div class="small muted">${escapeHtml(r.description)}</div>` : ''}</td>
          <td class="nowrap">${escapeHtml(formatDateTime(r.createdAt))}</td><td>${statusBadge(REPORT_STATUS, r.status)}</td>
          <td class="small">${escapeHtml(r.resolutionNote || '')}</td></tr>`).join('')}</tbody></table></div>`
        : emptyState({ iconName: 'flag', title: 'Bạn chưa gửi báo cáo nào', text: 'Nếu thấy tin đăng hoặc tài khoản có dấu hiệu vi phạm, hãy bấm "Báo cáo" ở trang chi tiết xe hoặc trang người bán.' });
      renderPagination(main.querySelector('#r-pages'), data.pagination, load);
    } catch (err) {
      list.innerHTML = errorState(err);
    }
  }
  load();
})();
