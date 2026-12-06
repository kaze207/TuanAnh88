// Duyệt tin đăng: chờ duyệt -> duyệt / từ chối; tin đang hiển thị -> ẩn do vi phạm; hiện lại
import { initAdmin } from '../../components/admin-layout.js';
import { get, post } from '../../core/api.js';
import { escapeHtml, safeUrl, qs, formatPrice, formatDateTime, formatKm, carUrl, CAR_STATUS, getQuery, setQuery, debounce, ORIGIN_LABELS } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, confirmDialog, openModal, toast, toastError, skeletonRows } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

const TABS = ['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SOLD', ''];
let state = { status: 'PENDING', q: '', page: 1 };

function actions(c) {
  const b = [`<button class="btn ghost sm" data-act="view" data-id="${c.id}">${icon('eye')}Xem chi tiết</button>`];
  if (c.status === 'PENDING') b.push(`<button class="btn success sm" data-act="approve" data-id="${c.id}">${icon('check')}Duyệt</button>`, `<button class="btn danger-outline sm" data-act="reject" data-id="${c.id}">Từ chối</button>`);
  if (c.status === 'APPROVED') b.push(`<button class="btn danger-outline sm" data-act="hide" data-id="${c.id}">${icon('eyeOff')}Ẩn do vi phạm</button>`);
  if (c.status === 'HIDDEN' && c.hiddenByModerator) b.push(`<button class="btn secondary sm" data-act="unhide" data-id="${c.id}">${icon('eye')}Hiện lại</button>`);
  return b.join('');
}

async function load() {
  const list = qs('#mod-list');
  list.innerHTML = skeletonRows(4);
  setQuery({ status: state.status, q: state.q, page: state.page > 1 ? state.page : '' });
  try {
    const data = await get('/admin/cars', { status: state.status, q: state.q, page: state.page, pageSize: 10 });
    const counts = data.statusCounts;
    qs('#mod-tabs').innerHTML = TABS.map((s) => `<button type="button" data-status="${s}" aria-selected="${s === state.status}">${s ? CAR_STATUS[s].label : 'Tất cả (trừ nháp)'}${s ? ` <span class="count">${counts[s] || 0}</span>` : ''}</button>`).join('');
    list.innerHTML = data.items.length ? data.items.map((c) => `
      <div class="list-card">
        <img class="media" src="${escapeHtml(safeUrl(c.thumbnailUrl, '/assets/img/car-placeholder.svg'))}" alt="">
        <div class="content"><h3>${escapeHtml(c.title)}</h3>
          <div class="meta"><span class="price">${escapeHtml(formatPrice(c.price))}</span><span>${c.year}</span><span>${escapeHtml(formatKm(c.mileage))}</span><span>${icon('pin')}${escapeHtml(c.districtName ? `${c.districtName}, ${c.provinceName}` : c.provinceName)}</span></div>
          <div class="meta mt-2"><span>${icon('user')}${escapeHtml(c.sellerName)} (${escapeHtml(c.sellerEmail)})</span><span>${icon('clock')}Gửi ${escapeHtml(formatDateTime(c.submittedAt || c.createdAt))}</span>
            ${c.openReports ? `<span class="badge danger">${c.openReports} báo cáo đang mở</span>` : ''}</div>
          ${c.rejectReason ? `<div class="small mt-2">Lý do từ chối: ${escapeHtml(c.rejectReason)}</div>` : ''}
          ${c.status === 'HIDDEN' ? `<div class="small mt-2">${c.hiddenByModerator ? 'Quản trị viên đã ẩn' : 'Showroom tự ẩn'}</div>` : ''}</div>
        <div class="side"><span class="badge ${CAR_STATUS[c.status].cls}">${CAR_STATUS[c.status].label}</span><div class="buttons">${actions(c)}</div></div>
      </div>`).join('')
      : emptyState({ iconName: 'check', title: state.status === 'PENDING' ? 'Không còn tin nào chờ duyệt' : 'Không có tin phù hợp', text: state.status === 'PENDING' ? 'Bạn đã xử lý hết hàng đợi.' : '' });
    renderPagination(qs('#mod-pages'), data.pagination, (p) => { state.page = p; load(); });
  } catch (err) {
    list.innerHTML = errorState(err);
  }
}

async function viewCar(id) {
  try {
    const { car, history } = await get(`/admin/cars/${id}`);
    const modal = openModal({
      title: car.title,
      wide: true,
      bodyHtml: `
        <div class="image-manager mb-4">${car.images.map((i) => `<div class="image-item"><img src="${escapeHtml(safeUrl(i.url))}" alt=""></div>`).join('') || '<p class="muted">Tin không có ảnh.</p>'}</div>
        <dl class="info-list">
          <dt>Giá</dt><dd class="price">${escapeHtml(formatPrice(car.price))}</dd>
          <dt>Hãng, dòng</dt><dd>${escapeHtml(car.brandName)} ${escapeHtml(car.modelName)} ${escapeHtml(car.version || '')}</dd>
          <dt>Năm, số km</dt><dd>${car.year} · ${escapeHtml(formatKm(car.mileage))}</dd>
          <dt>Thông số</dt><dd>${escapeHtml([car.bodyTypeName, car.fuelTypeName, car.transmissionName, ORIGIN_LABELS[car.origin], car.exteriorColor].filter(Boolean).join(' · '))}</dd>
          <dt>Nơi xem xe</dt><dd>${escapeHtml([car.addressLine, car.wardName, car.districtName, car.provinceName].filter(Boolean).join(', '))}</dd>
          <dt>Showroom</dt><dd>${escapeHtml(car.seller.fullName)} · ${escapeHtml(car.seller.phone || '')}</dd>
          <dt>Tiện nghi</dt><dd>${escapeHtml(car.features.map((f) => f.name).join(', ') || 'Không có')}</dd>
        </dl>
        <h3 class="mt-4">Mô tả</h3><div class="description small">${escapeHtml(car.description || '')}</div>
        <h3 class="mt-4">Lịch sử kiểm duyệt</h3>
        ${history.length ? `<ul class="timeline">${history.map((h) => `<li><strong>${escapeHtml(h.action)}</strong> ${escapeHtml(CAR_STATUS[h.fromStatus].label)} sang ${escapeHtml(CAR_STATUS[h.toStatus].label)}<div class="small muted">${escapeHtml(h.moderatorName)} · ${escapeHtml(formatDateTime(h.createdAt))}</div>${h.reason ? `<div class="small">${escapeHtml(h.reason)}</div>` : ''}</li>`).join('')}</ul>` : '<p class="small muted">Chưa có.</p>'}`,
      footerHtml: `<a class="btn ghost" href="${escapeHtml(carUrl(car))}" target="_blank" rel="noopener">Mở trang tin</a>${car.status === 'PENDING' ? `<button class="btn danger-outline" data-act="reject" data-id="${car.id}">Từ chối</button><button class="btn success" data-act="approve" data-id="${car.id}">Duyệt tin</button>` : ''}`,
    });
    modal.root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      modal.close();
      await act(b.dataset.act, car.id);
    }));
  } catch (err) {
    toastError(err);
  }
}

async function act(action, id) {
  try {
    if (action === 'approve') {
      await post(`/admin/cars/${id}/approve`);
      toast('Đã duyệt tin. Showroom đã nhận thông báo.', 'success');
    } else if (action === 'unhide') {
      await post(`/admin/cars/${id}/unhide`);
      toast('Đã hiện lại tin', 'success');
    } else {
      const reason = await confirmDialog({
        title: action === 'reject' ? 'Từ chối tin đăng' : 'Ẩn tin do vi phạm',
        message: 'Người bán sẽ thấy lý do này để sửa lại tin.',
        confirmText: action === 'reject' ? 'Từ chối tin' : 'Ẩn tin',
        danger: true,
        input: { label: 'Lý do', required: true, minLength: 5, multiline: true, placeholder: 'Ví dụ: ảnh không phải ảnh thật của xe, vui lòng chụp lại.' },
      });
      if (reason === null) return;
      await post(`/admin/cars/${id}/${action}`, { reason });
      toast(action === 'reject' ? 'Đã từ chối tin' : 'Đã ẩn tin', 'success');
    }
    load();
  } catch (err) {
    toastError(err);
  }
}

(async () => {
  const { main } = await initAdmin({ active: 'cars', title: 'Duyệt tin đăng', subtitle: 'Tin mới và tin vừa sửa đều phải qua bước này trước khi hiển thị.', permission: 'car.moderate' });
  const q = getQuery();
  state = { status: q.status !== undefined && TABS.includes(q.status) ? q.status : 'PENDING', q: q.q || '', page: Number(q.page) || 1 };
  main.innerHTML = `<div class="filter-bar"><div class="field grow"><label for="mod-q">Tìm theo tên xe, người bán, email</label><input id="mod-q" class="input" type="search" value="${escapeHtml(state.q)}"></div></div>
    <div class="tabs" id="mod-tabs" role="tablist"></div><div class="card" id="mod-list"></div><nav class="pagination" id="mod-pages"></nav>`;
  qs('#mod-q').addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); state.page = 1; load(); }, 400));
  qs('#mod-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-status]');
    if (!b) return;
    state.status = b.dataset.status;
    state.page = 1;
    load();
  });
  qs('#mod-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'view') viewCar(b.dataset.id);
    else act(b.dataset.act, b.dataset.id);
  });
  load();
})();
