import { initAdmin } from '../../components/admin-layout.js';
import { get, post } from '../../core/api.js';
import { hasPermission } from '../../core/auth.js';
import { escapeHtml, qs, formatDateTime, formatPrice, carUrl, TRANSACTION_STATUS, statusBadge, debounce } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, openModal, confirmDialog, toast, toastError, skeletonRows, starsHtml } from '../../core/ui.js';

let me = null;
const state = { status: '', q: '', page: 1 };
const STATUS_TEXT = { PENDING: 'Chờ xác nhận', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy' };

async function load() {
  const box = qs('#tx-list');
  box.innerHTML = skeletonRows(5);
  try {
    const data = await get('/admin/transactions', { ...state, pageSize: 15 });
    const s = data.summary;
    qs('#tx-summary').innerHTML = ['PENDING', 'COMPLETED', 'CANCELLED'].map((k) => `<div class="stat"><div class="label">${STATUS_TEXT[k]}</div><div class="value">${s[k] ? s[k].total : 0}</div><div class="note">${escapeHtml(formatPrice(s[k] ? s[k].value : 0))}</div></div>`).join('');
    box.innerHTML = data.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Mã</th><th>Xe</th><th>Showroom</th><th>Người mua</th><th>Giá chốt</th><th>Ngày tạo</th><th>Trạng thái</th><th class="text-right">Thao tác</th></tr></thead><tbody>
      ${data.items.map((t) => `<tr><td>${t.id}</td><td><a href="${escapeHtml(carUrl({ id: t.carId, title: t.carTitle }))}" target="_blank" rel="noopener">${escapeHtml(t.carTitle)}</a></td>
        <td>${escapeHtml(t.sellerName)}</td><td>${escapeHtml(t.buyerName)}</td><td class="price nowrap">${escapeHtml(formatPrice(t.agreedPrice))}</td>
        <td class="nowrap small">${escapeHtml(formatDateTime(t.createdAt))}</td><td>${statusBadge(TRANSACTION_STATUS, t.status)}${t.reviewRating ? `<div>${starsHtml(t.reviewRating)}</div>` : ''}</td>
        <td><div class="actions"><button class="btn ghost sm" data-act="history" data-id="${t.id}">Lịch sử</button>
          ${t.status === 'PENDING' && hasPermission(me, 'transaction.manage') ? `<button class="btn danger-outline sm" data-act="cancel" data-id="${t.id}">Hủy</button>` : ''}</div></td></tr>`).join('')}
      </tbody></table></div>` : emptyState({ iconName: 'handshake', title: 'Không có giao dịch phù hợp' });
    renderPagination(qs('#tx-pages'), data.pagination, (p) => { state.page = p; load(); });
  } catch (err) {
    box.innerHTML = errorState(err);
  }
}

(async () => {
  const ctx = await initAdmin({ active: 'transactions', title: 'Giao dịch', subtitle: 'Theo dõi giao dịch giữa khách hàng và showroom; hủy giao dịch chờ xác nhận nếu có dấu hiệu bất thường.', permission: 'transaction.view' });
  me = ctx.user;
  ctx.main.innerHTML = `<div class="stat-grid mb-4" id="tx-summary"></div>
    <div class="filter-bar"><div class="field grow"><label for="tx-q">Tìm theo tên xe, khách hàng, showroom</label><input id="tx-q" class="input" type="search"></div>
      <div class="field"><label for="tx-status">Trạng thái</label><select id="tx-status" class="select"><option value="">Tất cả</option>${Object.entries(STATUS_TEXT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div></div>
    <div class="card" id="tx-list"></div><nav class="pagination" id="tx-pages"></nav>`;
  qs('#tx-q').addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); state.page = 1; load(); }, 400));
  qs('#tx-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; load(); });
  qs('#tx-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    try {
      if (b.dataset.act === 'history') {
        const { items } = await get(`/admin/transactions/${b.dataset.id}/history`);
        openModal({ title: `Lịch sử giao dịch số ${b.dataset.id}`, bodyHtml: `<ul class="timeline">${items.map((h) => `<li><strong>${escapeHtml(STATUS_TEXT[h.toStatus])}</strong><div class="small muted">${escapeHtml(formatDateTime(h.changedAt))} · ${escapeHtml(h.changedByName || 'Hệ thống')}</div>${h.note ? `<div class="small">${escapeHtml(h.note)}</div>` : ''}</li>`).join('')}</ul>` });
        return;
      }
      const reason = await confirmDialog({ title: 'Hủy giao dịch', message: 'Khách hàng và showroom đều nhận thông báo.', confirmText: 'Hủy giao dịch', danger: true, input: { label: 'Lý do', required: true, minLength: 5 } });
      if (reason === null) return;
      await post(`/admin/transactions/${b.dataset.id}/cancel`, { reason });
      toast('Đã hủy giao dịch', 'success');
      load();
    } catch (err) {
      toastError(err);
    }
  });
  load();
})();
