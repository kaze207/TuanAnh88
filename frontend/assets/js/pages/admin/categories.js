// Quản lý danh mục xe: hãng, dòng xe, kiểu dáng, nhiên liệu, hộp số, tiện nghi
import { initAdmin } from '../../components/admin-layout.js';
import { get, post, put, del } from '../../core/api.js';
import { escapeHtml, qs } from '../../core/utils.js';
import { emptyState, errorState, confirmDialog, openModal, toast, toastError, setBusy, skeletonRows } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

const TYPES = {
  brands: { label: 'Hãng xe', fields: [['name', 'Tên hãng', 'text', true], ['country', 'Quốc gia', 'text'], ['sortOrder', 'Thứ tự hiển thị', 'number']] },
  models: { label: 'Dòng xe', fields: [['brandId', 'Hãng xe', 'brand', true], ['name', 'Tên dòng xe', 'text', true]] },
  'body-types': { label: 'Kiểu dáng', fields: [['code', 'Mã (chữ in hoa, ví dụ SUV)', 'code', true], ['name', 'Tên kiểu dáng', 'text', true], ['sortOrder', 'Thứ tự hiển thị', 'number']] },
  'fuel-types': { label: 'Nhiên liệu', fields: [['code', 'Mã (ví dụ GASOLINE)', 'code', true], ['name', 'Tên nhiên liệu', 'text', true], ['sortOrder', 'Thứ tự hiển thị', 'number']] },
  transmissions: { label: 'Hộp số', fields: [['code', 'Mã (ví dụ AUTOMATIC)', 'code', true], ['name', 'Tên hộp số', 'text', true], ['sortOrder', 'Thứ tự hiển thị', 'number']] },
  features: { label: 'Tiện nghi', fields: [['name', 'Tên tiện nghi', 'text', true], ['groupName', 'Nhóm (ví dụ An toàn)', 'text', true], ['sortOrder', 'Thứ tự hiển thị', 'number']] },
};
let type = 'brands';
let items = [];
let brands = [];
let brandFilter = '';

async function load() {
  const box = qs('#cat-list');
  box.innerHTML = skeletonRows(6);
  try {
    if (type === 'models' && !brands.length) brands = (await get('/admin/categories/brands')).items;
    items = (await get(`/admin/categories/${type}`)).items;
    const def = TYPES[type];
    const list = type === 'models' && brandFilter ? items.filter((i) => String(i.brandId) === brandFilter) : items;
    qs('#brand-filter-wrap').classList.toggle('hidden', type !== 'models');
    box.innerHTML = list.length ? `<div class="table-wrap"><table class="table"><thead><tr>${def.fields.map((f) => `<th>${f[1].replace(/ \(.*\)/, '')}</th>`).join('')}<th>Đang dùng</th><th>Trạng thái</th><th class="text-right">Thao tác</th></tr></thead><tbody>
      ${list.map((it) => `<tr>${def.fields.map(([k, , kind]) => `<td>${kind === 'brand' ? escapeHtml(it.brandName) : escapeHtml(it[k] ?? '')}</td>`).join('')}
        <td>${it.usageCount}</td><td>${it.isActive ? '<span class="badge success">Đang dùng</span>' : '<span class="badge">Ngừng sử dụng</span>'}</td>
        <td><div class="actions"><button class="btn ghost sm" data-act="edit" data-id="${it.id}">${icon('edit')}Sửa</button>
          <button class="btn secondary sm" data-act="toggle" data-id="${it.id}">${it.isActive ? 'Ngừng sử dụng' : 'Dùng lại'}</button>
          <button class="btn danger-outline sm" data-act="delete" data-id="${it.id}" ${it.usageCount ? 'disabled title="Đang được sử dụng, chỉ có thể ngừng sử dụng"' : ''}>${icon('trash')}</button></div></td></tr>`).join('')}
      </tbody></table></div>` : emptyState({ iconName: 'layers', title: `Chưa có ${def.label.toLowerCase()} nào` });
  } catch (err) {
    box.innerHTML = errorState(err);
  }
}

function payloadOf(it) {
  const out = { isActive: Boolean(it.isActive) };
  TYPES[type].fields.forEach(([k]) => { if (it[k] !== undefined) out[k] = it[k] === null ? '' : it[k]; });
  return out;
}

function openForm(item = null) {
  const def = TYPES[type];
  const input = ([k, label, kind, req]) => {
    const val = item ? item[k] ?? '' : kind === 'number' ? 0 : '';
    if (kind === 'brand') return `<div class="field"><label for="c-${k}" class="${req ? 'required' : ''}">${label}</label><select id="c-${k}" name="${k}" class="select">${brands.map((b) => `<option value="${b.id}" ${Number(val) === b.id || (!item && String(b.id) === brandFilter) ? 'selected' : ''}>${escapeHtml(b.name)}</option>`).join('')}</select></div>`;
    return `<div class="field"><label for="c-${k}" class="${req ? 'required' : ''}">${label}</label><input id="c-${k}" name="${k}" class="input" type="${kind === 'number' ? 'number' : 'text'}" ${kind === 'code' ? 'style="text-transform:uppercase"' : ''} value="${escapeHtml(val)}" ${req ? 'required' : ''} maxlength="100"></div>`;
  };
  const modal = openModal({
    title: item ? `Sửa ${def.label.toLowerCase()}` : `Thêm ${def.label.toLowerCase()}`,
    bodyHtml: `<form id="cat-form" class="stack">${def.fields.map(input).join('')}
      <label class="check"><input type="checkbox" name="isActive" ${!item || item.isActive ? 'checked' : ''}> Đang sử dụng</label>
      <div class="error-text hidden" id="cat-error"></div></form>`,
    footerHtml: '<button class="btn secondary" data-close type="button">Hủy</button><button class="btn" id="cat-save" type="button">Lưu</button>',
  });
  modal.root.querySelector('#cat-save').addEventListener('click', async (e) => {
    const form = modal.root.querySelector('#cat-form');
    const body = { isActive: form.isActive.checked };
    def.fields.forEach(([k, , kind]) => {
      const v = form[k].value.trim();
      body[k] = kind === 'number' || kind === 'brand' ? Number(v || 0) : kind === 'code' ? v.toUpperCase() : v;
    });
    setBusy(e.currentTarget, true);
    try {
      if (item) await put(`/admin/categories/${type}/${item.id}`, body);
      else await post(`/admin/categories/${type}`, body);
      modal.close();
      toast('Đã lưu danh mục', 'success');
      load();
    } catch (err) {
      const el = modal.root.querySelector('#cat-error');
      el.textContent = err.message;
      el.classList.remove('hidden');
      setBusy(e.currentTarget, false);
    }
  });
}

(async () => {
  const { main } = await initAdmin({
    active: 'categories', title: 'Danh mục xe', subtitle: 'Mục đang có tin sử dụng không xóa được, chỉ chuyển sang "Ngừng sử dụng" để ẩn khỏi biểu mẫu.', permission: 'category.manage',
    actionsHtml: `<button class="btn" id="cat-add" type="button">${icon('plus')}Thêm mới</button>`,
  });
  main.innerHTML = `<div class="tabs" id="cat-tabs">${Object.entries(TYPES).map(([k, v]) => `<button type="button" data-type="${k}" aria-selected="${k === type}">${v.label}</button>`).join('')}</div>
    <div class="filter-bar hidden" id="brand-filter-wrap"><div class="field"><label for="brand-filter">Lọc theo hãng</label><select id="brand-filter" class="select"></select></div></div>
    <div class="card" id="cat-list"></div>`;
  qs('#cat-tabs').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-type]');
    if (!b) return;
    type = b.dataset.type;
    qs('#cat-tabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    await load();
    if (type === 'models') qs('#brand-filter').innerHTML = `<option value="">Tất cả hãng</option>${brands.map((x) => `<option value="${x.id}" ${String(x.id) === brandFilter ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('')}`;
  });
  qs('#brand-filter').addEventListener('change', (e) => { brandFilter = e.target.value; load(); });
  qs('#cat-add').addEventListener('click', async () => {
    if (type === 'models' && !brands.length) brands = (await get('/admin/categories/brands')).items;
    openForm();
  });
  qs('#cat-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const item = items.find((i) => i.id === Number(b.dataset.id));
    try {
      if (b.dataset.act === 'edit') return openForm(item);
      if (b.dataset.act === 'toggle') {
        await put(`/admin/categories/${type}/${item.id}`, { ...payloadOf(item), isActive: !item.isActive });
        toast(item.isActive ? 'Đã ngừng sử dụng' : 'Đã dùng lại', 'success');
      }
      if (b.dataset.act === 'delete') {
        if (!(await confirmDialog({ title: 'Xóa danh mục', message: `Xóa "${item.name}"? Thao tác không hoàn tác được.`, confirmText: 'Xóa', danger: true }))) return null;
        await del(`/admin/categories/${type}/${item.id}`);
        toast('Đã xóa', 'success');
      }
      return load();
    } catch (err) {
      return toastError(err);
    }
  });
  load();
})();
