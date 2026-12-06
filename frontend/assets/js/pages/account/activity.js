import { initDashboard } from '../../components/dashboard-layout.js';
import { actionLabel, entityLabel } from '../../components/action-labels.js';
import { get } from '../../core/api.js';
import { escapeHtml, formatDateTime } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, skeletonRows } from '../../core/ui.js';

(async () => {
  const { main } = await initDashboard({ active: 'activity', title: 'Lịch sử hoạt động', subtitle: 'Các thao tác quan trọng trên tài khoản của bạn. Nếu thấy lạ, hãy đổi mật khẩu ngay.' });
  main.innerHTML = '<div class="card" id="a-list"></div><nav class="pagination" id="a-pages"></nav>';
  const list = main.querySelector('#a-list');
  async function load(page = 1) {
    list.innerHTML = skeletonRows(5);
    try {
      const data = await get('/users/me/activity', { page, pageSize: 20 });
      list.innerHTML = data.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Thời gian</th><th>Hoạt động</th><th>Đối tượng</th><th>Địa chỉ IP</th></tr></thead><tbody>
        ${data.items.map((a) => `<tr><td class="nowrap">${escapeHtml(formatDateTime(a.createdAt))}</td><td>${escapeHtml(actionLabel(a.action))}</td><td class="small muted">${escapeHtml(entityLabel(a.entityType, a.entityId))}</td><td class="small muted">${escapeHtml(a.ipAddress || '')}</td></tr>`).join('')}
        </tbody></table></div>` : emptyState({ iconName: 'activity', title: 'Chưa có hoạt động nào' });
      renderPagination(main.querySelector('#a-pages'), data.pagination, load);
    } catch (err) {
      list.innerHTML = errorState(err);
    }
  }
  load();
})();
