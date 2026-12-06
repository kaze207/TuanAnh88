// Phân quyền: bảng vai trò x quyền. Vai trò Admin luôn đủ quyền quản trị; 4 quyền bán xe chỉ dành cho Showroom TUAN ANH 88.
import { initAdmin } from '../../components/admin-layout.js';
import { get, put } from '../../core/api.js';
import { escapeHtml, qs, qsa } from '../../core/utils.js';
import { errorState, toast, toastError, setBusy } from '../../core/ui.js';

(async () => {
  const { main } = await initAdmin({
    active: 'roles', title: 'Phân quyền', subtitle: 'Bật hoặc tắt quyền cho từng vai trò. Thay đổi có hiệu lực ngay ở lần thao tác tiếp theo của người dùng.', permission: 'role.assign',
    actionsHtml: '<button class="btn" id="save-perms" type="button">Lưu phân quyền</button>',
  });
  let data;
  try {
    data = await get('/admin/roles');
  } catch (err) {
    main.innerHTML = errorState(err);
    return;
  }
  const showroomRole = data.showroomRole || 'SELLER';
  const showroomOnly = new Set(data.showroomOnlyPermissions || []);
  const groups = data.permissions.reduce((a, p) => { (a[p.groupName] = a[p.groupName] || []).push(p); return a; }, {});
  main.innerHTML = `
    <div class="alert info mb-4">Khách chưa đăng nhập (Guest) chỉ xem trang chủ, danh sách xe, tìm kiếm và chi tiết xe. Bốn quyền bán xe chỉ dành cho vai trò Showroom TUAN ANH 88 — không thể cấp cho Khách hàng, Nhân viên hay Admin.</div>
    <div class="card"><div class="table-wrap"><table class="table perm-table no-stack">
      <thead><tr><th>Quyền</th>${data.roles.map((r) => `<th>${escapeHtml(r.name)}<div class="small subtle">${r.userCount} tài khoản</div></th>`).join('')}</tr></thead>
      <tbody>${Object.entries(groups).map(([g, perms]) => `
        <tr><td colspan="${data.roles.length + 1}" class="bold" style="background:var(--surface-2)">${escapeHtml(g)}</td></tr>
        ${perms.map((p) => {
          const isShowroomOnly = showroomOnly.has(p.code);
          return `<tr><td>${escapeHtml(p.name)}<div class="small subtle">${escapeHtml(p.code)}${isShowroomOnly ? ' · Chỉ dành cho showroom TUAN ANH 88' : ''}</div></td>
          ${data.roles.map((r) => {
            const locked = !r.editable || (isShowroomOnly && r.code !== showroomRole);
            return `<td><input type="checkbox" aria-label="${escapeHtml(`${r.name}: ${p.name}`)}" title="${locked && isShowroomOnly && r.code !== showroomRole ? 'Chỉ dành cho showroom TUAN ANH 88' : ''}" data-role="${r.id}" data-perm="${p.id}" ${r.permissionIds.includes(p.id) ? 'checked' : ''} ${locked ? 'disabled' : ''}></td>`;
          }).join('')}</tr>`;
        }).join('')}`).join('')}
      </tbody></table></div></div>`;
  qs('#save-perms').addEventListener('click', async (e) => {
    setBusy(e.currentTarget, true, 'Đang lưu...');
    try {
      for (const role of data.roles.filter((r) => r.editable)) {
        const ids = qsa(`input[data-role="${role.id}"]:checked`).map((i) => Number(i.dataset.perm));
        const changed = ids.length !== role.permissionIds.length || ids.some((x) => !role.permissionIds.includes(x));
        if (changed) {
          await put(`/admin/roles/${role.id}/permissions`, { permissionIds: ids });
          role.permissionIds = ids;
        }
      }
      toast('Đã lưu phân quyền', 'success');
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(e.currentTarget, false);
    }
  });
})();
