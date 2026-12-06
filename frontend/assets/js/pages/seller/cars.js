// Quản lý tin đăng của người bán: lọc theo trạng thái, gửi duyệt, ẩn/hiện, đánh dấu đã bán, xóa nháp
import { initDashboard } from '../../components/dashboard-layout.js';
import { get, post, del } from '../../core/api.js';
import { escapeHtml, safeUrl, qs, formatPrice, formatDateTime, formatNumber, carUrl, CAR_STATUS, getQuery, setQuery, debounce } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, confirmDialog, openModal, toast, toastError, setBusy, skeletonRows } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

const TABS = ['', 'APPROVED', 'PENDING', 'DRAFT', 'REJECTED', 'HIDDEN', 'SOLD'];
let state = { status: '', q: '', page: 1 };

function actions(c) {
  const b = [];
  const edit = `<a class="btn secondary sm" href="/seller/car-form.html?id=${c.id}">${icon('edit')}Sửa</a>`;
  if (c.status === 'DRAFT') b.push(edit, `<button class="btn sm" data-act="submit" data-id="${c.id}">Gửi duyệt</button>`, `<button class="btn danger-outline sm" data-act="delete" data-id="${c.id}">${icon('trash')}Xóa</button>`);
  if (c.status === 'PENDING') b.push(edit);
  if (c.status === 'REJECTED') b.push(`<a class="btn sm" href="/seller/car-form.html?id=${c.id}">${icon('edit')}Sửa và gửi lại</a>`);
  if (c.status === 'APPROVED') b.push(edit, `<button class="btn secondary sm" data-act="hide" data-id="${c.id}">${icon('eyeOff')}Ẩn tin</button>`, `<button class="btn success sm" data-act="sold" data-id="${c.id}">${icon('check')}Đã bán</button>`);
  if (c.status === 'HIDDEN' && !c.hiddenByModerator) b.push(edit, `<button class="btn secondary sm" data-act="unhide" data-id="${c.id}">${icon('eye')}Hiện lại</button>`, `<button class="btn success sm" data-act="sold" data-id="${c.id}">${icon('check')}Đã bán</button>`);
  if (c.status === 'HIDDEN' && c.hiddenByModerator) b.push(`<a class="btn sm" href="/seller/car-form.html?id=${c.id}">${icon('edit')}Sửa để gửi duyệt lại</a>`);
  if (['APPROVED', 'SOLD'].includes(c.status)) b.push(`<a class="btn ghost sm" href="${escapeHtml(carUrl(c))}">Xem tin</a>`);
  return b.join('');
}

function note(c) {
  if (c.status === 'REJECTED' && c.rejectReason) return `<div class="alert danger small mt-2">Lý do từ chối: ${escapeHtml(c.rejectReason)}</div>`;
  if (c.status === 'HIDDEN' && c.hiddenByModerator) return `<div class="alert warning small mt-2">Quản trị viên đã ẩn tin${c.lastModerationReason ? `: ${escapeHtml(c.lastModerationReason)}` : ''}. Hãy sửa tin rồi gửi duyệt lại.</div>`;
  if (c.status === 'PENDING') return '<div class="small muted mt-2">Tin đang chờ quản trị viên duyệt. Bạn sẽ nhận thông báo khi có kết quả.</div>';
  if (c.pendingTransactionCount) return '<div class="alert info small mt-2">Đang có giao dịch chờ người mua xác nhận.</div>';
  return '';
}

async function load() {
  const list = qs('#car-list');
  list.innerHTML = skeletonRows(4);
  setQuery({ status: state.status, q: state.q, page: state.page > 1 ? state.page : '' });
  try {
    const data = await get('/cars/mine', { status: state.status, q: state.q, page: state.page, pageSize: 10 });
    const counts = data.statusCounts;
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    qs('#car-tabs').innerHTML = TABS.map((s) => `<button type="button" data-status="${s}" aria-selected="${s === state.status}">${s ? CAR_STATUS[s].label : 'Tất cả'} <span class="count">${s ? counts[s] || 0 : total}</span></button>`).join('');
    list.innerHTML = data.items.length ? data.items.map((c) => `
      <div class="list-card">
        <img class="media" src="${escapeHtml(safeUrl(c.thumbnailUrl, '/assets/img/car-placeholder.svg'))}" alt="">
        <div class="content"><h3>${escapeHtml(c.title)}</h3>
          <div class="meta"><span class="price">${escapeHtml(formatPrice(c.price))}</span><span>${icon('pin')}${escapeHtml(c.districtName ? `${c.districtName}, ${c.provinceName}` : c.provinceName)}</span><span>${icon('clock')}Cập nhật ${escapeHtml(formatDateTime(c.updatedAt))}</span></div>
          <div class="meta mt-2"><span title="Lượt xem">${icon('eye')}${formatNumber(c.viewCount)} lượt xem</span><span>${icon('heart')}${c.favoriteCount} lượt lưu</span>
            <span>${icon('calendar')}${c.appointmentCount} lịch hẹn${c.pendingAppointmentCount ? ` (<a href="/seller/appointments.html">${c.pendingAppointmentCount} chờ xác nhận</a>)` : ''}</span><span>${icon('message')}${c.conversationCount} trò chuyện</span></div>
          ${note(c)}</div>
        <div class="side"><span class="badge ${CAR_STATUS[c.status].cls}">${CAR_STATUS[c.status].label}</span><div class="buttons">${actions(c)}</div></div>
      </div>`).join('')
      : emptyState({ iconName: 'car', title: state.status || state.q ? 'Không có tin phù hợp' : 'Showroom chưa có xe nào', text: 'Thêm xe mới của showroom tại Hà Nội. Xe sẽ hiển thị sau khi được duyệt.', actionHtml: '<a class="btn" href="/seller/car-form.html">Thêm xe</a>' });
    renderPagination(qs('#car-pages'), data.pagination, (p) => { state.page = p; load(); });
  } catch (err) {
    list.innerHTML = errorState(err);
  }
}

async function openSold(id) {
  let buyers;
  try {
    ({ items: buyers } = await get(`/cars/${id}/interested-buyers`));
  } catch (err) {
    buyers = [];
  }
  const car = await get(`/cars/${id}/edit`);
  const modal = openModal({
    title: 'Đánh dấu xe đã bán',
    bodyHtml: `<p class="muted mb-4">${escapeHtml(car.title)}</p>
      <div class="field"><span class="label">Bạn bán xe cho ai?</span>
        <label class="check"><input type="radio" name="mode" value="BUYER" ${buyers.length ? 'checked' : 'disabled'}> Người mua trên TUAN ANH 88 (người mua xác nhận xong mới hoàn tất, sau đó họ được đánh giá bạn)</label>
        <label class="check"><input type="radio" name="mode" value="OUTSIDE" ${buyers.length ? '' : 'checked'}> Người mua bên ngoài (tin chuyển sang Đã bán ngay)</label></div>
      <div id="buyer-fields" class="stack mt-4 ${buyers.length ? '' : 'hidden'}">
        <div class="field"><label for="s-buyer" class="required">Người mua</label><select id="s-buyer" class="select">${buyers.map((b) => `<option value="${b.id}" data-appt="${b.appointmentId || ''}">${escapeHtml(b.fullName)} (${escapeHtml(b.email)})${b.hasAppointment ? ' · đã đặt lịch' : ''}${b.hasConversation ? ' · đã nhắn tin' : ''}</option>`).join('')}</select>
          <div class="hint">Chỉ hiện người đã đặt lịch hoặc nhắn tin về xe này.</div></div>
        <div class="field"><label for="s-price" class="required">Giá chốt (triệu đồng)</label><input id="s-price" type="number" class="input" min="1" step="1" value="${Math.round(car.price / 1e6)}"></div>
        <div class="field"><label for="s-note">Ghi chú</label><input id="s-note" class="input" maxlength="500" placeholder="Ví dụ: thanh toán chuyển khoản, giao xe tại nhà"></div>
      </div>
      ${buyers.length ? '' : '<p class="small muted mt-4">Chưa có ai đặt lịch hoặc nhắn tin về xe này nên chỉ chọn được bán bên ngoài.</p>'}
      <div class="error-text hidden mt-2" id="s-error"></div>`,
    footerHtml: '<button class="btn secondary" data-close type="button">Hủy</button><button class="btn success" id="s-ok" type="button">Xác nhận</button>',
  });
  const root = modal.root;
  root.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', () => {
    root.querySelector('#buyer-fields').classList.toggle('hidden', r.value !== 'BUYER' || !r.checked);
  }));
  root.querySelector('#s-ok').addEventListener('click', async (e) => {
    const mode = root.querySelector('input[name="mode"]:checked').value;
    const body = { mode };
    if (mode === 'BUYER') {
      const sel = root.querySelector('#s-buyer');
      body.buyerId = Number(sel.value);
      body.agreedPrice = Math.round(Number(root.querySelector('#s-price').value) * 1e6);
      const appt = sel.selectedOptions[0].dataset.appt;
      if (appt) body.appointmentId = Number(appt);
      body.note = root.querySelector('#s-note').value.trim();
    }
    setBusy(e.currentTarget, true);
    try {
      await post(`/cars/${id}/sold`, body);
      modal.close();
      toast(mode === 'BUYER' ? 'Đã tạo giao dịch. Chờ người mua xác nhận đã nhận xe.' : 'Đã chuyển tin sang Đã bán', 'success');
      load();
    } catch (err) {
      const el = root.querySelector('#s-error');
      el.textContent = err.message;
      el.classList.remove('hidden');
      setBusy(e.currentTarget, false);
    }
  });
}

(async () => {
  const { main } = await initDashboard({
    active: 'seller-cars', title: 'Xe của showroom', subtitle: 'Sửa tin đã duyệt sẽ phải chờ duyệt lại để đảm bảo thông tin trung thực.',
    actionsHtml: `<a class="btn" href="/seller/car-form.html">${icon('plus')}Thêm xe</a>`,
  });
  const q = getQuery();
  state = { status: TABS.includes(q.status) ? q.status : '', q: q.q || '', page: Number(q.page) || 1 };
  main.innerHTML = `<div class="filter-bar"><div class="field grow"><label for="car-q">Tìm trong tin của tôi</label><input id="car-q" class="input" type="search" value="${escapeHtml(state.q)}" placeholder="Tên xe, dòng xe..."></div></div>
    <div class="tabs" id="car-tabs" role="tablist"></div><div class="card" id="car-list"></div><nav class="pagination" id="car-pages"></nav>`;
  qs('#car-q').addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); state.page = 1; load(); }, 400));
  qs('#car-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-status]');
    if (!b) return;
    state.status = b.dataset.status;
    state.page = 1;
    load();
  });
  qs('#car-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { id, act } = b.dataset;
    try {
      if (act === 'sold') return openSold(id);
      if (act === 'delete') {
        if (!(await confirmDialog({ title: 'Xóa tin nháp', message: 'Tin nháp và ảnh sẽ bị xóa vĩnh viễn.', confirmText: 'Xóa tin', danger: true }))) return null;
        await del(`/cars/${id}`);
        toast('Đã xóa tin nháp', 'success');
      } else if (act === 'hide') {
        if (!(await confirmDialog({ title: 'Ẩn tin đăng', message: 'Tin sẽ không hiển thị với người mua cho đến khi bạn hiện lại.', confirmText: 'Ẩn tin' }))) return null;
        await post(`/cars/${id}/hide`);
        toast('Đã ẩn tin', 'success');
      } else {
        await post(`/cars/${id}/${act}`);
        toast(act === 'submit' ? 'Đã gửi duyệt' : 'Đã hiện lại tin', 'success');
      }
      return load();
    } catch (err) {
      return toastError(err);
    }
  });
  load();
})();
