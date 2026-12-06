import { initDashboard } from '../../components/dashboard-layout.js';
import { get, post } from '../../core/api.js';
import { escapeHtml, safeUrl, formatDateTime } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, skeletonRows, toast } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

(async () => {
  const { main } = await initDashboard({
    active: 'notifications', title: 'Thông báo', subtitle: 'Cập nhật về tin đăng, lịch hẹn, tin nhắn và giao dịch.',
    actionsHtml: '<button class="btn secondary sm" id="read-all" type="button">Đánh dấu đã đọc tất cả</button>',
  });
  let unread = false;
  let page = 1;
  main.innerHTML = `<div class="tabs"><button type="button" data-unread="0" aria-selected="true">Tất cả</button><button type="button" data-unread="1" aria-selected="false">Chưa đọc</button></div>
    <div class="card" id="n-list"></div><nav class="pagination" id="n-pages"></nav>`;
  const list = main.querySelector('#n-list');
  async function load() {
    list.innerHTML = skeletonRows(5);
    try {
      const data = await get('/notifications', { unread, page, pageSize: 15 });
      list.innerHTML = data.items.length ? data.items.map((n) => `
        <a class="list-card ${n.isRead ? '' : 'unread'}" href="${escapeHtml(safeUrl(n.linkUrl, '#'))}" data-id="${n.id}" style="text-decoration:none;color:inherit;${n.isRead ? '' : 'background:var(--navy-50)'}">
          <span class="avatar">${icon('bell')}</span>
          <div class="content"><h3>${escapeHtml(n.title)}</h3>${n.content ? `<div class="small">${escapeHtml(n.content)}</div>` : ''}<div class="small subtle mt-2">${escapeHtml(formatDateTime(n.createdAt))}</div></div>
          ${n.isRead ? '' : '<span class="badge info">Mới</span>'}
        </a>`).join('')
        : emptyState({ iconName: 'bell', title: unread ? 'Không có thông báo chưa đọc' : 'Chưa có thông báo nào' });
      renderPagination(main.querySelector('#n-pages'), data.pagination, (p) => { page = p; load(); });
    } catch (err) {
      list.innerHTML = errorState(err);
    }
  }
  main.querySelector('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-unread]');
    if (!b) return;
    unread = b.dataset.unread === '1';
    page = 1;
    main.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    load();
  });
  list.addEventListener('click', (e) => {
    const a = e.target.closest('[data-id]');
    if (a) post(`/notifications/${a.dataset.id}/read`).catch(() => {});
  });
  document.getElementById('read-all').addEventListener('click', async () => {
    await post('/notifications/read-all');
    toast('Đã đánh dấu tất cả là đã đọc', 'success');
    load();
  });
  load();
})();
