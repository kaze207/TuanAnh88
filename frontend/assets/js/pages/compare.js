import { initPage } from '../components/page.js';
import { getCompareIds, removeCompare } from '../components/compare-store.js';
import { get } from '../core/api.js';
import { escapeHtml, safeUrl, qs, formatPrice, formatKm, carUrl, ORIGIN_LABELS } from '../core/utils.js';
import { emptyState, errorState, skeletonRows } from '../core/ui.js';
import { icon } from '../core/icons.js';

function best(cars, key, mode) {
  const values = cars.map((c) => c[key]).filter((v) => v !== null && v !== undefined);
  if (values.length < 2) return null;
  return mode === 'min' ? Math.min(...values) : Math.max(...values);
}

async function render() {
  const box = qs('#compare-box');
  const ids = getCompareIds();
  if (!ids.length) {
    box.innerHTML = emptyState({ iconName: 'scale', title: 'Chưa chọn xe nào để so sánh', text: 'Bấm biểu tượng so sánh trên thẻ xe để thêm tối đa 3 xe.', actionHtml: '<a class="btn" href="/cars.html">Chọn xe để so sánh</a>' });
    return;
  }
  box.innerHTML = skeletonRows(6);
  try {
    const { items } = await get('/cars/compare', { ids: ids.join(',') });
    if (!items.length) {
      box.innerHTML = emptyState({ iconName: 'scale', title: 'Các xe đã chọn không còn hiển thị', actionHtml: '<a class="btn" href="/cars.html">Chọn xe khác</a>' });
      return;
    }
    const minPrice = best(items, 'price', 'min');
    const maxYear = best(items, 'year', 'max');
    const minKm = best(items, 'mileage', 'min');
    const allFeatures = [...new Set(items.flatMap((c) => c.features))].sort();
    const row = (label, fn) => `<tr><th scope="row">${label}</th>${items.map((c) => `<td>${fn(c)}</td>`).join('')}</tr>`;
    const mark = (cond, text) => (cond ? `<span class="best">${text}</span>` : text);
    box.innerHTML = `<div class="table-wrap"><table class="compare-table">
      <thead><tr><th>Xe</th>${items.map((c) => `<td class="car-head"><img src="${escapeHtml(safeUrl(c.thumbnailUrl, '/assets/img/car-placeholder.svg'))}" alt="">
        <a href="${escapeHtml(carUrl(c))}"><strong>${escapeHtml(c.title)}</strong></a>
        <div class="mt-2"><button class="btn ghost sm" data-remove="${c.id}">${icon('x')}Bỏ khỏi so sánh</button></div></td>`).join('')}</tr></thead>
      <tbody>
        ${row('Giá bán', (c) => mark(c.price === minPrice, `<span class="price">${escapeHtml(formatPrice(c.price))}</span>`))}
        ${row('Trạng thái', (c) => (c.status === 'SOLD' ? '<span class="badge info">Đã bán</span>' : '<span class="badge success">Đang bán</span>'))}
        ${row('Năm sản xuất', (c) => mark(c.year === maxYear, escapeHtml(c.year)))}
        ${row('Số km đã đi', (c) => mark(c.mileage === minKm, escapeHtml(formatKm(c.mileage))))}
        ${row('Hãng, dòng', (c) => `${escapeHtml(c.brandName)} ${escapeHtml(c.modelName)}`)}
        ${row('Phiên bản', (c) => escapeHtml(c.version || ''))}
        ${row('Kiểu dáng', (c) => escapeHtml(c.bodyTypeName))}
        ${row('Nhiên liệu', (c) => escapeHtml(c.fuelTypeName))}
        ${row('Hộp số', (c) => escapeHtml(c.transmissionName))}
        ${row('Động cơ', (c) => (c.engineCapacity ? `${c.engineCapacity} lít` : c.fuelTypeCode === 'ELECTRIC' ? 'Điện' : ''))}
        ${row('Số chỗ', (c) => escapeHtml(c.seats || ''))}
        ${row('Xuất xứ', (c) => escapeHtml(ORIGIN_LABELS[c.origin] || ''))}
        ${row('Màu ngoại thất', (c) => escapeHtml(c.exteriorColor || ''))}
        ${row('Số đời chủ', (c) => escapeHtml(c.ownerCount || ''))}
        ${row('Khu vực', (c) => escapeHtml(c.provinceName))}
        ${allFeatures.map((f) => row(escapeHtml(f), (c) => (c.features.includes(f) ? `<span class="best">${icon('check')}</span>` : '<span class="subtle">Không có</span>'))).join('')}
      </tbody></table></div>
      <p class="small muted card-body mb-0">Chữ xanh đánh dấu giá thấp nhất, năm sản xuất mới nhất, số km ít nhất và tiện nghi có trang bị.</p>`;
    box.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', () => { removeCompare(Number(b.dataset.remove)); render(); }));
  } catch (err) {
    box.innerHTML = errorState(err);
  }
}

(async () => {
  await initPage({ active: 'compare' });
  render();
})();
