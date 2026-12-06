// Nhật ký hệ thống (AuditLogs) và nhật ký kiểm duyệt (ModerationLogs)
import { initAdmin } from '../../components/admin-layout.js';
import { actionLabel, entityLabel } from '../../components/action-labels.js';
import { get } from '../../core/api.js';
import { hasPermission } from '../../core/auth.js';
import { escapeHtml, qs, formatDateTime, carUrl, CAR_STATUS } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, skeletonRows } from '../../core/ui.js';

const MOD_LABELS = { APPROVE: 'Duyệt', REJECT: 'Từ chối', HIDE: 'Ẩn', UNHIDE: 'Hiện lại' };
let tab = 'audit';
let state = { action: '', from: '', to: '', page: 1 };

function detailsText(d) {
  if (!d) return '';
  return Object.entries(d).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ');
}

async function load() {
  const box = qs('#log-list');
  box.innerHTML = skeletonRows(8);
  try {
    if (tab === 'audit') {
      const data = await get('/admin/logs/audit', { ...state, pageSize: 30 });
      const sel = qs('#log-action');
      if (sel.options.length <= 1) sel.innerHTML = `<option value="">Tất cả thao tác</option>${data.actions.map((a) => `<option value="${a}">${escapeHtml(actionLabel(a))}</option>`).join('')}`;
      box.innerHTML = data.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Đối tượng</th><th>Chi tiết</th><th>IP</th></tr></thead><tbody>
        ${data.items.map((l) => `<tr><td class="nowrap small">${escapeHtml(formatDateTime(l.createdAt))}</td><td>${escapeHtml(l.userName || 'Khách')}<div class="small subtle">${escapeHtml(l.userEmail || '')}</div></td>
          <td>${escapeHtml(actionLabel(l.action))}</td><td class="small">${escapeHtml(entityLabel(l.entityType, l.entityId))}</td><td class="small muted">${escapeHtml(detailsText(l.details))}</td><td class="small subtle">${escapeHtml(l.ipAddress || '')}</td></tr>`).join('')}
        </tbody></table></div>` : emptyState({ iconName: 'activity', title: 'Không có nhật ký phù hợp' });
      renderPagination(qs('#log-pages'), data.pagination, (p) => { state.page = p; load(); });
    } else {
      const data = await get('/admin/logs/moderation', { ...state, pageSize: 30 });
      box.innerHTML = data.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Thời gian</th><th>Người kiểm duyệt</th><th>Thao tác</th><th>Tin đăng</th><th>Trạng thái</th><th>Lý do</th></tr></thead><tbody>
        ${data.items.map((l) => `<tr><td class="nowrap small">${escapeHtml(formatDateTime(l.createdAt))}</td><td>${escapeHtml(l.moderatorName)}</td><td>${escapeHtml(MOD_LABELS[l.action] || l.action)}</td>
          <td><a href="${escapeHtml(carUrl({ id: l.carId, title: l.carTitle }))}" target="_blank" rel="noopener">${escapeHtml(l.carTitle)}</a></td>
          <td class="small">${escapeHtml(CAR_STATUS[l.fromStatus].label)} sang ${escapeHtml(CAR_STATUS[l.toStatus].label)}</td><td class="small">${escapeHtml(l.reason || '')}</td></tr>`).join('')}
        </tbody></table></div>` : emptyState({ iconName: 'activity', title: 'Chưa có nhật ký kiểm duyệt' });
      renderPagination(qs('#log-pages'), data.pagination, (p) => { state.page = p; load(); });
    }
  } catch (err) {
    box.innerHTML = errorState(err);
  }
}

(async () => {
  const { user, main } = await initAdmin({ active: 'logs', title: 'Nhật ký hệ thống', subtitle: 'Ghi lại đăng nhập, thao tác quản trị và lịch sử kiểm duyệt tin đăng.', permission: ['log.view', 'car.moderate'] });
  const canAudit = hasPermission(user, 'log.view');
  if (!canAudit) tab = 'moderation';
  main.innerHTML = `<div class="tabs" id="log-tabs">${canAudit ? '<button type="button" data-tab="audit" aria-selected="true">Nhật ký thao tác</button>' : ''}<button type="button" data-tab="moderation" aria-selected="${!canAudit}">Nhật ký kiểm duyệt</button></div>
    <div class="filter-bar">
      <div class="field" id="log-action-wrap"><label for="log-action">Thao tác</label><select id="log-action" class="select"><option value="">Tất cả thao tác</option></select></div>
      <div class="field"><label for="log-from">Từ ngày</label><input id="log-from" class="input" type="date"></div>
      <div class="field"><label for="log-to">Đến ngày</label><input id="log-to" class="input" type="date"></div>
    </div><div class="card" id="log-list"></div><nav class="pagination" id="log-pages"></nav>`;
  qs('#log-action-wrap').classList.toggle('hidden', tab !== 'audit');
  qs('#log-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    state = { ...state, action: '', page: 1 };
    qs('#log-action').value = '';
    qs('#log-action-wrap').classList.toggle('hidden', tab !== 'audit');
    qs('#log-tabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    load();
  });
  qs('#log-action').addEventListener('change', (e) => { state.action = e.target.value; state.page = 1; load(); });
  qs('#log-from').addEventListener('change', (e) => { state.from = e.target.value; state.page = 1; load(); });
  qs('#log-to').addEventListener('change', (e) => { state.to = e.target.value; state.page = 1; load(); });
  load();
})();
