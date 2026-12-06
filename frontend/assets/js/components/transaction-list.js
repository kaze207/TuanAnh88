// Danh sách giao dịch dùng chung cho người mua và người bán
import { get, post } from '../core/api.js';
import { escapeHtml, safeUrl, formatDateTime, formatPrice, carUrl, TRANSACTION_STATUS, statusBadge } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { emptyState, errorState, renderPagination, confirmDialog, openModal, toast, toastError, setBusy, skeletonRows, starsHtml } from '../core/ui.js';

const TABS = [['', 'Tất cả'], ['PENDING', 'Chờ xác nhận'], ['COMPLETED', 'Đã hoàn thành'], ['CANCELLED', 'Đã hủy']];
const STATUS_TEXT = { PENDING: 'Chờ xác nhận', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy' };

export function mountTransactionList(main, { role }) {
  let status = '';
  let page = 1;
  main.innerHTML = `${role === 'buyer' ? '<div class="alert info mb-4">Khi showroom tạo giao dịch cho bạn, hãy bấm "Xác nhận đã nhận xe" sau khi đã nhận xe và giấy tờ. Sau đó bạn có thể đánh giá showroom.</div>' : ''}
    <div class="tabs" role="tablist">${TABS.map(([v, l]) => `<button type="button" role="tab" data-status="${v}" aria-selected="${v === status}">${l}</button>`).join('')}</div>
    <div class="card" id="tx-list"></div><nav class="pagination" id="tx-pages"></nav>`;
  const list = main.querySelector('#tx-list');

  function actions(t) {
    const b = [];
    if (role === 'buyer' && t.status === 'PENDING') {
      b.push(`<button class="btn success sm" data-act="confirm" data-id="${t.id}">${icon('check')}Xác nhận đã nhận xe</button>`);
      b.push(`<button class="btn danger-outline sm" data-act="cancel" data-id="${t.id}">Từ chối</button>`);
    }
    if (role === 'seller' && t.status === 'PENDING') b.push(`<button class="btn danger-outline sm" data-act="cancel" data-id="${t.id}">Hủy giao dịch</button>`);
    if (t.canReview) b.push(`<button class="btn sm" data-act="review" data-id="${t.id}" data-title="${escapeHtml(t.carTitle)}">${icon('star')}Đánh giá showroom</button>`);
    b.push(`<button class="btn ghost sm" data-act="history" data-id="${t.id}">Lịch sử</button>`);
    return b.join('');
  }

  async function load() {
    list.innerHTML = skeletonRows(4);
    try {
      const data = await get('/transactions', { role, status, page, pageSize: 10 });
      list.innerHTML = data.items.length ? data.items.map((t) => `
        <div class="list-card">
          <img class="media" src="${escapeHtml(safeUrl(t.thumbnailUrl, '/assets/img/car-placeholder.svg'))}" alt="">
          <div class="content"><h3><a href="${escapeHtml(carUrl({ id: t.carId, title: t.carTitle }))}">${escapeHtml(t.carTitle)}</a></h3>
            <div class="meta"><span>${icon('money')}Giá chốt: <strong class="price">${escapeHtml(formatPrice(t.agreedPrice))}</strong></span>
              <span>${icon('user')}${role === 'seller' ? `Người mua: ${escapeHtml(t.buyerName)}` : `Showroom: <a href="/seller-profile.html">${escapeHtml(t.sellerName)}</a>`}</span>
              <span>${icon('clock')}Tạo lúc ${escapeHtml(formatDateTime(t.createdAt))}</span>
              ${t.completedAt ? `<span>${icon('check')}Hoàn thành ${escapeHtml(formatDateTime(t.completedAt))}</span>` : ''}</div>
            ${t.note ? `<div class="small mt-2">Ghi chú: ${escapeHtml(t.note)}</div>` : ''}
            ${t.reviewId ? `<div class="small mt-2">Đã đánh giá: ${starsHtml(t.reviewRating)}</div>` : ''}</div>
          <div class="side">${statusBadge(TRANSACTION_STATUS, t.status)}<div class="buttons">${actions(t)}</div></div>
        </div>`).join('')
        : emptyState({ iconName: 'handshake', title: 'Chưa có giao dịch', text: role === 'seller' ? 'Khi bán xe cho một khách đã đặt lịch hoặc nhắn tin, hãy vào "Xe của showroom" và chọn "Đánh dấu đã bán".' : 'Giao dịch do showroom tạo sẽ hiện ở đây để bạn xác nhận.' });
      renderPagination(main.querySelector('#tx-pages'), data.pagination, (p) => { page = p; load(); });
    } catch (err) {
      list.innerHTML = errorState(err);
    }
  }

  function openReview(id, title) {
    let rating = 5;
    const modal = openModal({
      title: 'Đánh giá showroom',
      bodyHtml: `<p class="muted">Giao dịch: <strong>${escapeHtml(title)}</strong></p>
        <div class="field"><span class="label">Số sao</span><div class="star-input" role="radiogroup" aria-label="Số sao">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" aria-label="${n} sao" class="on">${icon('star')}</button>`).join('')}</div></div>
        <div class="field mt-4"><label for="rv-comment">Nhận xét</label><textarea id="rv-comment" class="textarea" maxlength="1000" placeholder="Xe có đúng mô tả không? Showroom hỗ trợ thế nào?"></textarea></div>`,
      footerHtml: '<button class="btn secondary" data-close type="button">Để sau</button><button class="btn" id="rv-send" type="button">Gửi đánh giá</button>',
    });
    const stars = modal.root.querySelectorAll('[data-star]');
    stars.forEach((s) => s.addEventListener('click', () => {
      rating = Number(s.dataset.star);
      stars.forEach((x) => x.classList.toggle('on', Number(x.dataset.star) <= rating));
    }));
    modal.root.querySelector('#rv-send').addEventListener('click', async (e) => {
      setBusy(e.currentTarget, true, 'Đang gửi...');
      try {
        await post('/reviews', { transactionId: Number(id), rating, comment: modal.root.querySelector('#rv-comment').value.trim() });
        modal.close();
        toast('Cảm ơn bạn đã đánh giá', 'success');
        load();
      } catch (err) {
        toastError(err);
        setBusy(e.currentTarget, false);
      }
    });
  }

  async function openHistory(id) {
    try {
      const { items } = await get(`/transactions/${id}/history`);
      openModal({
        title: 'Lịch sử giao dịch',
        bodyHtml: `<ul class="timeline">${items.map((h) => `<li><strong>${escapeHtml(STATUS_TEXT[h.toStatus] || h.toStatus)}</strong><div class="small muted">${escapeHtml(formatDateTime(h.changedAt))} · ${escapeHtml(h.changedByName || 'Hệ thống')}</div>${h.note ? `<div class="small">${escapeHtml(h.note)}</div>` : ''}</li>`).join('')}</ul>`,
      });
    } catch (err) {
      toastError(err);
    }
  }

  main.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-status]');
    if (!b) return;
    status = b.dataset.status;
    page = 1;
    main.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    load();
  });

  list.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { id, act } = b.dataset;
    try {
      if (act === 'review') return openReview(id, b.dataset.title);
      if (act === 'history') return openHistory(id);
      if (act === 'confirm') {
        const ok = await confirmDialog({ title: 'Xác nhận đã nhận xe', message: 'Chỉ xác nhận khi bạn đã nhận xe và giấy tờ. Xe sẽ chuyển sang trạng thái Đã bán.', confirmText: 'Tôi đã nhận xe' });
        if (!ok) return null;
        await post(`/transactions/${id}/confirm`);
        toast('Giao dịch đã hoàn thành. Hãy đánh giá showroom nhé!', 'success');
      } else {
        const reason = await confirmDialog({ title: role === 'buyer' ? 'Từ chối giao dịch' : 'Hủy giao dịch', message: 'Bên còn lại sẽ nhận được thông báo.', confirmText: role === 'buyer' ? 'Từ chối' : 'Hủy giao dịch', danger: true, input: { label: 'Lý do', maxLength: 500 } });
        if (reason === null) return null;
        await post(`/transactions/${id}/cancel`, { reason });
        toast('Đã hủy giao dịch', 'success');
      }
      return load();
    } catch (err) {
      return toastError(err);
    }
  });
  load();
}
