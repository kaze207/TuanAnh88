// Xử lý báo cáo vi phạm: PENDING -> PROCESSING -> RESOLVED / REJECTED, có thể kèm ẩn tin hoặc khóa tài khoản
import { initAdmin } from '../../components/admin-layout.js';
import { get, post } from '../../core/api.js';
import { hasPermission } from '../../core/auth.js';
import { escapeHtml, qs, formatDateTime, carUrl, REPORT_STATUS, statusBadge, CAR_STATUS } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, openModal, toast, setBusy, skeletonRows } from '../../core/ui.js';

let me = null;
const state = { status: 'PENDING', targetType: '', page: 1 };
let current = [];

function processModal(r) {
  const canHide = hasPermission(me, 'car.moderate') && r.targetType === 'CAR' && r.carStatus === 'APPROVED';
  const canLock = hasPermission(me, 'user.manage') && (r.targetType === 'USER' ? r.reportedUserStatus === 'ACTIVE' : true);
  const modal = openModal({
    title: `Xử lý báo cáo số ${r.id}`,
    bodyHtml: `<dl class="info-list mb-4">
        <dt>Người báo cáo</dt><dd>${escapeHtml(r.reporterName)}</dd>
        <dt>Đối tượng</dt><dd>${r.targetType === 'CAR' ? `Tin: <a href="${escapeHtml(carUrl({ id: r.carId, title: r.carTitle }))}" target="_blank" rel="noopener">${escapeHtml(r.carTitle)}</a> (${escapeHtml(CAR_STATUS[r.carStatus] ? CAR_STATUS[r.carStatus].label : '')})` : `Tài khoản: ${escapeHtml(r.reportedUserName)}`}</dd>
        <dt>Lý do</dt><dd>${escapeHtml(r.reasonLabel)}</dd><dt>Mô tả</dt><dd>${escapeHtml(r.description || 'Không có')}</dd></dl>
      <form id="p-form" class="stack">
        <div class="field"><label for="p-status" class="required">Kết quả</label><select id="p-status" class="select">
          ${r.status === 'PENDING' ? '<option value="PROCESSING">Đang xử lý (đã tiếp nhận)</option>' : ''}
          <option value="RESOLVED">Đã xử lý (vi phạm có thật)</option><option value="REJECTED">Không chấp nhận (không vi phạm)</option></select></div>
        <div class="field"><label for="p-action">Biện pháp kèm theo</label><select id="p-action" class="select"><option value="NONE">Không áp dụng</option>
          ${canHide ? '<option value="HIDE_CAR">Ẩn tin đăng</option>' : ''}${canLock ? `<option value="LOCK_USER">Khóa tài khoản ${r.targetType === 'CAR' ? 'showroom' : 'bị báo cáo'}</option>` : ''}</select>
          <div class="hint">Biện pháp chỉ áp dụng khi chọn "Đã xử lý".</div></div>
        <div class="field"><label for="p-note">Ghi chú gửi người báo cáo</label><textarea id="p-note" class="textarea" maxlength="500" placeholder="Ví dụ: đã ẩn tin và yêu cầu showroom cập nhật thông tin."></textarea></div>
        <div class="error-text hidden" id="p-error"></div></form>`,
    footerHtml: '<button class="btn secondary" data-close type="button">Đóng</button><button class="btn" id="p-save" type="button">Lưu kết quả</button>',
  });
  modal.root.querySelector('#p-save').addEventListener('click', async (e) => {
    const body = { status: modal.root.querySelector('#p-status').value, action: modal.root.querySelector('#p-action').value, note: modal.root.querySelector('#p-note').value.trim() };
    const err = modal.root.querySelector('#p-error');
    if (body.action !== 'NONE' && body.status !== 'RESOLVED') { err.textContent = 'Chỉ áp dụng biện pháp khi chọn "Đã xử lý"'; err.classList.remove('hidden'); return; }
    setBusy(e.currentTarget, true);
    try {
      await post(`/admin/reports/${r.id}/process`, body);
      modal.close();
      toast('Đã cập nhật báo cáo. Người báo cáo đã nhận thông báo.', 'success');
      load();
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
      setBusy(e.currentTarget, false);
    }
  });
}

async function load() {
  const box = qs('#rp-list');
  box.innerHTML = skeletonRows(5);
  try {
    const data = await get('/admin/reports', { ...state, pageSize: 15 });
    current = data.items;
    const c = data.statusCounts;
    qs('#rp-tabs').innerHTML = ['PENDING', 'PROCESSING', 'RESOLVED', 'REJECTED', ''].map((s) => `<button type="button" data-status="${s}" aria-selected="${s === state.status}">${s ? REPORT_STATUS[s].label : 'Tất cả'}${s ? ` <span class="count">${c[s] || 0}</span>` : ''}</button>`).join('');
    box.innerHTML = data.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Mã</th><th>Đối tượng</th><th>Lý do</th><th>Người báo cáo</th><th>Ngày gửi</th><th>Trạng thái</th><th class="text-right">Thao tác</th></tr></thead><tbody>
      ${data.items.map((r) => `<tr><td>${r.id}</td>
        <td>${r.targetType === 'CAR' ? `<span class="badge info">Tin xe</span> <a href="${escapeHtml(carUrl({ id: r.carId, title: r.carTitle }))}" target="_blank" rel="noopener">${escapeHtml(r.carTitle)}</a>` : `<span class="badge">Tài khoản</span> ${escapeHtml(r.reportedUserName)}${r.reportedUserStatus === 'LOCKED' ? ' (đã khóa)' : ''}`}</td>
        <td>${escapeHtml(r.reasonLabel)}${r.description ? `<div class="small muted clamp-2">${escapeHtml(r.description)}</div>` : ''}</td>
        <td>${escapeHtml(r.reporterName)}</td><td class="nowrap small">${escapeHtml(formatDateTime(r.createdAt))}</td>
        <td>${statusBadge(REPORT_STATUS, r.status)}${r.handledByName ? `<div class="small subtle">${escapeHtml(r.handledByName)}</div>` : ''}${r.resolutionNote ? `<div class="small muted">${escapeHtml(r.resolutionNote)}</div>` : ''}</td>
        <td><div class="actions">${['PENDING', 'PROCESSING'].includes(r.status) && hasPermission(me, 'report.process') ? `<button class="btn sm" data-id="${r.id}">Xử lý</button>` : ''}</div></td></tr>`).join('')}
      </tbody></table></div>` : emptyState({ iconName: 'flag', title: state.status === 'PENDING' ? 'Không có báo cáo chờ xử lý' : 'Không có báo cáo phù hợp' });
    renderPagination(qs('#rp-pages'), data.pagination, (p) => { state.page = p; load(); });
  } catch (err) {
    box.innerHTML = errorState(err);
  }
}

(async () => {
  const ctx = await initAdmin({ active: 'reports', title: 'Báo cáo vi phạm', subtitle: 'Tiếp nhận, xử lý và phản hồi báo cáo của người dùng.', permission: 'report.view' });
  me = ctx.user;
  ctx.main.innerHTML = `<div class="filter-bar"><div class="field"><label for="rp-type">Đối tượng</label><select id="rp-type" class="select"><option value="">Tất cả</option><option value="CAR">Tin xe</option><option value="USER">Tài khoản</option></select></div></div>
    <div class="tabs" id="rp-tabs"></div><div class="card" id="rp-list"></div><nav class="pagination" id="rp-pages"></nav>`;
  qs('#rp-type').addEventListener('change', (e) => { state.targetType = e.target.value; state.page = 1; load(); });
  qs('#rp-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-status]');
    if (!b) return;
    state.status = b.dataset.status;
    state.page = 1;
    load();
  });
  qs('#rp-list').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (b) processModal(current.find((r) => r.id === Number(b.dataset.id)));
  });
  load();
})();
