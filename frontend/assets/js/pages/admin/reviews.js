import { initAdmin } from '../../components/admin-layout.js';
import { get, post } from '../../core/api.js';
import { escapeHtml, qs, formatDateTime } from '../../core/utils.js';
import { emptyState, errorState, renderPagination, toast, toastError, skeletonRows, starsHtml } from '../../core/ui.js';

let state = { hidden: 'all', page: 1 };

async function load() {
  const box = qs('#rv-list');
  box.innerHTML = skeletonRows(5);
  try {
    const data = await get('/admin/reviews', { ...state, pageSize: 15 });
    box.innerHTML = data.items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Số sao</th><th>Nhận xét</th><th>Người đánh giá</th><th>Showroom</th><th>Ngày</th><th>Hiển thị</th><th class="text-right">Thao tác</th></tr></thead><tbody>
      ${data.items.map((r) => `<tr><td>${starsHtml(r.rating)}</td><td>${escapeHtml(r.comment || '')}<div class="small muted">Xe: ${escapeHtml(r.carTitle)}</div></td>
        <td>${escapeHtml(r.reviewerName)}</td><td><a href="/seller-profile.html" target="_blank" rel="noopener">${escapeHtml(r.sellerName)}</a></td>
        <td class="nowrap small">${escapeHtml(formatDateTime(r.createdAt))}</td><td>${r.isHidden ? '<span class="badge">Đang ẩn</span>' : '<span class="badge success">Hiển thị</span>'}</td>
        <td><div class="actions"><button class="btn ${r.isHidden ? 'secondary' : 'danger-outline'} sm" data-id="${r.id}" data-hidden="${r.isHidden}">${r.isHidden ? 'Hiện lại' : 'Ẩn đánh giá'}</button></div></td></tr>`).join('')}
      </tbody></table></div>` : emptyState({ iconName: 'star', title: 'Chưa có đánh giá nào' });
    renderPagination(qs('#rv-pages'), data.pagination, (p) => { state.page = p; load(); });
  } catch (err) {
    box.innerHTML = errorState(err);
  }
}

(async () => {
  const { main } = await initAdmin({ active: 'reviews', title: 'Đánh giá', subtitle: 'Ẩn các đánh giá vi phạm tiêu chuẩn cộng đồng. Đánh giá bị ẩn không tính vào điểm của showroom.', permission: 'review.moderate' });
  main.innerHTML = `<div class="tabs" id="rv-tabs"><button type="button" data-h="all" aria-selected="true">Tất cả</button><button type="button" data-h="visible" aria-selected="false">Đang hiển thị</button><button type="button" data-h="hidden" aria-selected="false">Đang ẩn</button></div>
    <div class="card" id="rv-list"></div><nav class="pagination" id="rv-pages"></nav>`;
  qs('#rv-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-h]');
    if (!b) return;
    state = { hidden: b.dataset.h, page: 1 };
    qs('#rv-tabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    load();
  });
  qs('#rv-list').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    try {
      await post(`/admin/reviews/${b.dataset.id}/${b.dataset.hidden === 'true' ? 'unhide' : 'hide'}`);
      toast('Đã cập nhật đánh giá', 'success');
      load();
    } catch (err) {
      toastError(err);
    }
  });
  load();
})();
