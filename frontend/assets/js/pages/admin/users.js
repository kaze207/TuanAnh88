// Quản lý tài khoản: tìm kiếm, lọc, xem chi tiết, khóa/mở khóa, gán vai trò
import { initAdmin } from '../../components/admin-layout.js';
import { actionLabel } from '../../components/action-labels.js';
import { get, post, put } from '../../core/api.js';
import { hasPermission } from '../../core/auth.js';
import { escapeHtml, qs, formatDate, formatDateTime, avatarHtml, ROLE_LABELS, CAR_STATUS, debounce } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, confirmDialog, openModal, toast, toastError, setBusy, skeletonRows } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

let me = null;
const state = { q: '', status: '', role: '', page: 1 };

async function load() {
  const box = qs('#user-list');
  box.innerHTML = skeletonRows(6);
  try {
    const data = await get('/admin/users', { ...state, pageSize: 15 });
    box.innerHTML = data.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Trạng thái</th><th>Tin đăng</th><th>Ngày tạo</th><th>Đăng nhập gần nhất</th><th class="text-right">Thao tác</th></tr></thead><tbody>
      ${data.items.map((u) => `<tr>
        <td><div class="row">${avatarHtml(u.fullName, null, 'sm')}<div><strong>${escapeHtml(u.fullName)}</strong><div class="small muted">${escapeHtml(u.email)}${u.phone ? ` · ${escapeHtml(u.phone)}` : ''}</div></div></div></td>
        <td>${u.roles.map((r) => `<span class="badge ${r === 'ADMIN' ? 'navy' : r === 'STAFF' ? 'info' : ''}">${escapeHtml(ROLE_LABELS[r] || r)}</span>`).join(' ')}</td>
        <td>${u.status === 'ACTIVE' ? '<span class="badge success">Hoạt động</span>' : `<span class="badge danger" title="${escapeHtml(u.lockReason || '')}">Bị khóa</span>`}</td>
        <td>${u.carCount}</td><td class="nowrap">${escapeHtml(formatDate(u.createdAt))}</td><td class="nowrap small">${escapeHtml(formatDateTime(u.lastLoginAt) || 'Chưa đăng nhập')}</td>
        <td><div class="actions"><button class="btn ghost sm" data-act="detail" data-id="${u.id}">Chi tiết</button>
          ${hasPermission(me, 'role.assign') ? `<button class="btn secondary sm" data-act="roles" data-id="${u.id}" data-roles="${u.roles.join(',')}" data-name="${escapeHtml(u.fullName)}">${icon('key')}Vai trò</button>` : ''}
          ${hasPermission(me, 'user.manage') && u.id !== me.id ? (u.status === 'ACTIVE'
    ? `<button class="btn danger-outline sm" data-act="lock" data-id="${u.id}" data-name="${escapeHtml(u.fullName)}">${icon('lock')}Khóa</button>`
    : `<button class="btn secondary sm" data-act="unlock" data-id="${u.id}">${icon('unlock')}Mở khóa</button>`) : ''}</div></td>
      </tr>`).join('')}</tbody></table></div>` : emptyState({ iconName: 'users', title: 'Không tìm thấy tài khoản phù hợp' });
    renderPagination(qs('#user-pages'), data.pagination, (p) => { state.page = p; load(); });
  } catch (err) {
    box.innerHTML = errorState(err);
  }
}

async function detail(id) {
  try {
    const u = await get(`/admin/users/${id}`);
    openModal({
      title: u.fullName,
      wide: true,
      bodyHtml: `<div class="row mb-4">${avatarHtml(u.fullName, u.avatarUrl, 'lg')}<div><div><strong>${escapeHtml(u.email)}</strong></div><div class="small muted">${escapeHtml(u.phone || 'Chưa có số điện thoại')} · ${escapeHtml(u.provinceName || '')}</div>
          <div class="small muted">Tham gia ${escapeHtml(formatDate(u.createdAt))}</div>${u.status === 'LOCKED' ? `<div class="badge danger mt-2">Bị khóa: ${escapeHtml(u.lockReason || '')}</div>` : ''}</div></div>
        <dl class="info-list"><dt>Vai trò</dt><dd>${escapeHtml(u.roles.map((r) => r.name).join(', '))}</dd>
          <dt>Tin đăng</dt><dd>${Object.entries(u.carStatusCounts).map(([s, n]) => `${escapeHtml(CAR_STATUS[s].label)}: ${n}`).join(' · ') || 'Chưa có'}</dd>
          <dt>Đã đặt lịch</dt><dd>${u.stats.appointmentCount} lần</dd><dt>Đã mua</dt><dd>${u.stats.boughtCount} xe</dd><dt>Bị báo cáo</dt><dd>${u.stats.reportedCount} lần</dd></dl>
        <h3 class="mt-4">Hoạt động gần đây</h3>
        <div class="table-wrap"><table class="table"><tbody>${u.recentActivity.map((a) => `<tr><td class="nowrap small">${escapeHtml(formatDateTime(a.createdAt))}</td><td>${escapeHtml(actionLabel(a.action))}</td><td class="small muted">${escapeHtml(a.ipAddress || '')}</td></tr>`).join('') || '<tr><td class="muted">Chưa có</td></tr>'}</tbody></table></div>`,
    });
  } catch (err) {
    toastError(err);
  }
}

function editRoles(id, current, name) {
  const roles = ['CUSTOMER', 'SELLER', 'STAFF', 'ADMIN'];
  const modal = openModal({
    title: `Vai trò của ${name}`,
    bodyHtml: `<p class="small muted">Một tài khoản có thể có nhiều vai trò. Vai trò Showroom TUAN ANH 88 cố định cho đúng một tài khoản showroom (không gán thêm và không gỡ bỏ).</p>
      <div class="stack">${roles.map((r) => `<label class="check"><input type="checkbox" value="${r}" ${current.includes(r) ? 'checked' : ''} ${r === 'SELLER' ? 'disabled' : ''}> <strong>${ROLE_LABELS[r]}</strong>${r === 'SELLER' ? ' <span class="small subtle">(cố định, không thể thay đổi)</span>' : ''}</label>`).join('')}</div>
      <div class="error-text hidden mt-2" id="role-error"></div>`,
    footerHtml: '<button class="btn secondary" data-close type="button">Hủy</button><button class="btn" id="role-save" type="button">Lưu vai trò</button>',
  });
  modal.root.querySelector('#role-save').addEventListener('click', async (e) => {
    const selected = Array.from(modal.root.querySelectorAll('input:checked')).map((i) => i.value);
    const err = modal.root.querySelector('#role-error');
    if (!selected.length) { err.textContent = 'Chọn ít nhất một vai trò'; err.classList.remove('hidden'); return; }
    setBusy(e.currentTarget, true);
    try {
      await put(`/admin/users/${id}/roles`, { roles: selected });
      modal.close();
      toast('Đã cập nhật vai trò', 'success');
      load();
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
      setBusy(e.currentTarget, false);
    }
  });
}

(async () => {
  const ctx = await initAdmin({ active: 'users', title: 'Quản lý tài khoản', subtitle: 'Khóa tài khoản sẽ đăng xuất người đó ngay lập tức.', permission: 'user.view' });
  me = ctx.user;
  ctx.main.innerHTML = `<div class="filter-bar">
      <div class="field grow"><label for="u-q">Tìm theo tên, email, số điện thoại</label><input id="u-q" class="input" type="search"></div>
      <div class="field"><label for="u-status">Trạng thái</label><select id="u-status" class="select"><option value="">Tất cả</option><option value="ACTIVE">Hoạt động</option><option value="LOCKED">Bị khóa</option></select></div>
      <div class="field"><label for="u-role">Vai trò</label><select id="u-role" class="select"><option value="">Tất cả</option>${Object.entries(ROLE_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
    </div><div class="card" id="user-list"></div><nav class="pagination" id="user-pages"></nav>`;
  qs('#u-q').addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); state.page = 1; load(); }, 400));
  qs('#u-status').addEventListener('change', (e) => { state.status = e.target.value; state.page = 1; load(); });
  qs('#u-role').addEventListener('change', (e) => { state.role = e.target.value; state.page = 1; load(); });
  qs('#user-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { id, act } = b.dataset;
    try {
      if (act === 'detail') return detail(id);
      if (act === 'roles') return editRoles(id, b.dataset.roles.split(','), b.dataset.name);
      if (act === 'lock') {
        const reason = await confirmDialog({ title: `Khóa tài khoản ${b.dataset.name}`, message: 'Người dùng bị đăng xuất ngay và không đăng nhập được nữa. Tin đăng của họ cũng bị ẩn khỏi trang công khai.', confirmText: 'Khóa tài khoản', danger: true, input: { label: 'Lý do khóa', required: true, minLength: 5 } });
        if (reason === null) return null;
        await post(`/admin/users/${id}/lock`, { reason });
        toast('Đã khóa tài khoản', 'success');
      }
      if (act === 'unlock') {
        await post(`/admin/users/${id}/unlock`);
        toast('Đã mở khóa tài khoản', 'success');
      }
      return load();
    } catch (err) {
      return toastError(err);
    }
  });
  load();
})();
