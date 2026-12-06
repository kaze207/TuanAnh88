import { initDashboard } from '../../components/dashboard-layout.js';
import { carCardHtml, bindCarCardActions } from '../../components/car-card.js';
import { get } from '../../core/api.js';
import { emptyState, errorState, skeletonCards, renderPagination } from '../../core/ui.js';

(async () => {
  const { main } = await initDashboard({ active: 'favorites', title: 'Xe yêu thích', subtitle: 'Những xe bạn đã lưu để xem lại.' });
  main.innerHTML = '<div class="car-grid" id="fav-list"></div><nav class="pagination" id="fav-pages"></nav>';
  const list = main.querySelector('#fav-list');
  bindCarCardActions(list);
  async function load(page = 1) {
    list.innerHTML = skeletonCards(3);
    try {
      const data = await get('/favorites', { page, pageSize: 12 });
      list.innerHTML = data.items.length ? data.items.map((c) => carCardHtml(c)).join('')
        : emptyState({ iconName: 'heart', title: 'Chưa có xe yêu thích', text: 'Bấm biểu tượng trái tim trên thẻ xe để lưu lại.', actionHtml: '<a class="btn" href="/cars.html">Tìm xe ngay</a>' });
      renderPagination(main.querySelector('#fav-pages'), data.pagination, load);
    } catch (err) {
      list.innerHTML = errorState(err);
    }
  }
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fav]');
    if (btn && btn.getAttribute('aria-pressed') === 'true') setTimeout(() => btn.closest('.car-card').remove(), 300);
  });
  load();
})();
