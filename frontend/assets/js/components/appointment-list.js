// Danh sách lịch hẹn dùng chung cho người mua (account) và người bán (seller)
import { get, post } from '../core/api.js';
import { escapeHtml, safeUrl, formatDateTime, formatPrice, carUrl, APPOINTMENT_STATUS, statusBadge, timeAgo } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { emptyState, errorState, renderPagination, confirmDialog, toast, toastError, skeletonRows } from '../core/ui.js';

const TABS = [['', 'Tất cả'], ['PENDING', 'Chờ xác nhận'], ['CONFIRMED', 'Đã xác nhận'], ['COMPLETED', 'Đã hoàn thành'], ['CANCELLED', 'Đã hủy']];

export function mountAppointmentList(main, { role, userId }) {
  let status = '';
  let page = 1;
  main.innerHTML = `<div class="tabs" role="tablist">${TABS.map(([v, l]) => `<button type="button" role="tab" data-status="${v}" aria-selected="${v === status}">${l}</button>`).join('')}</div>
    <div class="card" id="appt-list"></div><nav class="pagination" id="appt-pages"></nav>`;
  const list = main.querySelector('#appt-list');

  function actions(a) {
    const btns = [];
    const isPast = new Date(a.scheduledAt).getTime() <= Date.now();
    if (role === 'seller') {
      if (a.status === 'PENDING') {
        btns.push(`<button class="btn success sm" data-act="confirm" data-id="${a.id}">${icon('check')}Xác nhận</button>`);
        btns.push(`<button class="btn danger-outline sm" data-act="reject" data-id="${a.id}">Từ chối</button>`);
      }
      if (a.status === 'CONFIRMED') {
        btns.push(`<button class="btn sm" data-act="complete" data-id="${a.id}" ${isPast ? '' : 'disabled title="Chưa đến giờ hẹn"'}>Đã xem xe xong</button>`);
        btns.push(`<button class="btn danger-outline sm" data-act="cancel" data-id="${a.id}">Hủy lịch</button>`);
      }
    } else if (['PENDING', 'CONFIRMED'].includes(a.status)) {
      btns.push(`<button class="btn danger-outline sm" data-act="cancel" data-id="${a.id}">Hủy lịch</button>`);
    }
    btns.push(`<a class="btn ghost sm" href="${escapeHtml(carUrl({ id: a.carId, title: a.carTitle }))}">Xem xe</a>`);
    return btns.join('');
  }

  function cancelNote(a) {
    if (a.status !== 'CANCELLED') return '';
    const by = a.cancelledBy === a.sellerId ? 'Showroom' : a.cancelledBy === a.buyerId ? 'Khách hàng' : 'Hệ thống';
    return `<div class="small muted mt-2">${by} đã hủy${a.cancelReason ? `: ${escapeHtml(a.cancelReason)}` : ''}</div>`;
  }

  async function load() {
    list.innerHTML = skeletonRows(4);
    try {
      const data = await get('/appointments', { role, status, page, pageSize: 10 });
      if (!data.items.length) {
        list.innerHTML = emptyState({
          iconName: 'calendar',
          title: status ? 'Không có lịch hẹn ở trạng thái này' : 'Chưa có lịch hẹn nào',
          text: role === 'seller' ? 'Khi khách đặt lịch xem xe của bạn, lịch hẹn sẽ hiện ở đây.' : 'Mở trang chi tiết xe và bấm "Đặt lịch xem xe".',
          actionHtml: role === 'seller' ? '' : '<a class="btn" href="/cars.html">Tìm xe</a>',
        });
      } else {
        list.innerHTML = data.items.map((a) => {
          const other = role === 'seller' ? { label: 'Khách', name: a.buyerName, phone: a.buyerPhone } : { label: 'Showroom', name: a.sellerName, phone: a.sellerPhone };
          return `<div class="list-card">
            <img class="media" src="${escapeHtml(safeUrl(a.thumbnailUrl, '/assets/img/car-placeholder.svg'))}" alt="">
            <div class="content"><h3>${escapeHtml(a.carTitle)}</h3>
              <div class="meta"><span>${icon('clock')}<strong>${escapeHtml(formatDateTime(a.scheduledAt))}</strong> (${a.durationMinutes} phút)</span>
                <span>${icon('user')}${other.label}: ${escapeHtml(other.name)}</span>${other.phone ? `<span>${icon('phone')}<a href="tel:${escapeHtml(other.phone)}">${escapeHtml(other.phone)}</a></span>` : ''}
                <span>${icon('pin')}${escapeHtml([a.addressLine, a.districtName, a.provinceName].filter(Boolean).join(', '))}</span><span>${icon('tag')}${escapeHtml(formatPrice(a.carPrice))}</span></div>
              ${a.note ? `<div class="small mt-2">Lời nhắn: ${escapeHtml(a.note)}</div>` : ''}${cancelNote(a)}
              <div class="small subtle mt-2">Đặt ${escapeHtml(timeAgo(a.createdAt))}${a.carStatus === 'SOLD' ? ' · Xe đã bán' : ''}</div></div>
            <div class="side">${statusBadge(APPOINTMENT_STATUS, a.status)}<div class="buttons">${actions(a)}</div></div></div>`;
        }).join('');
      }
      renderPagination(main.querySelector('#appt-pages'), data.pagination, (p) => { page = p; load(); });
    } catch (err) {
      list.innerHTML = errorState(err);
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
    if (!b || b.disabled) return;
    const id = b.dataset.id;
    const act = b.dataset.act;
    try {
      if (act === 'confirm') {
        await post(`/appointments/${id}/confirm`);
        toast('Đã xác nhận lịch hẹn. Khách sẽ nhận được thông báo.', 'success');
      } else if (act === 'complete') {
        await post(`/appointments/${id}/complete`);
        toast('Đã đánh dấu hoàn thành buổi xem xe', 'success');
      } else {
        const reason = await confirmDialog({
          title: act === 'reject' ? 'Từ chối lịch hẹn' : 'Hủy lịch hẹn',
          message: act === 'reject' ? 'Khách sẽ nhận thông báo kèm lý do.' : 'Bên còn lại sẽ nhận thông báo kèm lý do.',
          confirmText: act === 'reject' ? 'Từ chối lịch' : 'Hủy lịch',
          danger: true,
          input: { label: 'Lý do', placeholder: 'Ví dụ: tôi bận đột xuất, xin hẹn ngày khác', maxLength: 500 },
        });
        if (reason === null) return;
        await post(`/appointments/${id}/${act}`, { reason });
        toast(act === 'reject' ? 'Đã từ chối lịch hẹn' : 'Đã hủy lịch hẹn', 'success');
      }
      load();
    } catch (err) {
      toastError(err);
    }
  });
  load();
  return { reload: load, userId };
}
