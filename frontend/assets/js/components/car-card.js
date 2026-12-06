// Thẻ hiển thị một tin xe + xử lý nút yêu thích, so sánh
import { escapeHtml, safeUrl, formatPrice, formatKm, timeAgo, carUrl, CAR_STATUS } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { post, del } from '../core/api.js';
import { getCurrentUser, loginUrl } from '../core/auth.js';
import { toast, toastError } from '../core/ui.js';
import { getCompareIds, toggleCompare } from './compare-store.js';

const PLACEHOLDER = '/assets/img/car-placeholder.svg';

export function carCardHtml(car, { showStatus = false } = {}) {
  const compareIds = getCompareIds();
  const inCompare = compareIds.includes(car.id);
  const img = safeUrl(car.thumbnailUrl, PLACEHOLDER);
  const badges = [];
  if (car.status === 'SOLD') badges.push('<span class="badge dark">Đã bán</span>');
  else if (showStatus && CAR_STATUS[car.status]) badges.push(`<span class="badge ${CAR_STATUS[car.status].cls}">${CAR_STATUS[car.status].label}</span>`);
  if (car.fuelTypeCode === 'ELECTRIC') badges.push('<span class="badge success">Xe điện</span>');
  return `
  <article class="car-card" data-car-id="${car.id}">
    <div class="thumb">
      <img src="${escapeHtml(img)}" alt="${escapeHtml(car.title)}" loading="lazy" width="400" height="250">
      <div class="badges">${badges.join('')}</div>
      <div class="actions">
        <button type="button" class="fav" data-fav="${car.id}" aria-pressed="${car.isFavorite ? 'true' : 'false'}" aria-label="Lưu xe yêu thích" title="Lưu xe yêu thích">${icon('heart')}</button>
        <button type="button" class="compare" data-compare="${car.id}" aria-pressed="${inCompare ? 'true' : 'false'}" aria-label="So sánh xe" title="So sánh">${icon('scale')}</button>
      </div>
    </div>
    <div class="body">
      <h3 class="title clamp-2"><a href="${escapeHtml(carUrl(car))}">${escapeHtml(car.title)}</a></h3>
      <div class="price">${escapeHtml(formatPrice(car.price))}</div>
      <div class="specs">
        <span>${icon('calendar')}${escapeHtml(car.year)}</span>
        <span>${icon('gauge')}${escapeHtml(formatKm(car.mileage))}</span>
        <span>${icon('fuel')}${escapeHtml(car.fuelTypeName || '')}</span>
        <span>${icon('transmission')}${escapeHtml(car.transmissionName || '')}</span>
      </div>
      <div class="meta"><span>${icon('pin')} ${escapeHtml(car.districtName || car.provinceName || '')}</span><span>${escapeHtml(timeAgo(car.approvedAt || car.createdAt))}</span></div>
    </div>
  </article>`;
}

/** Gắn xử lý nút yêu thích, so sánh cho mọi thẻ xe trong vùng chứa (dùng một lần cho mỗi vùng) */
export function bindCarCardActions(container) {
  if (!container || container.dataset.bound) return;
  container.dataset.bound = '1';
  container.addEventListener('click', async (e) => {
    const favBtn = e.target.closest('[data-fav]');
    const cmpBtn = e.target.closest('[data-compare]');
    if (!favBtn && !cmpBtn) return;
    e.preventDefault();
    e.stopPropagation();
    if (cmpBtn) {
      const id = Number(cmpBtn.dataset.compare);
      const state = toggleCompare(id);
      if (state !== null) cmpBtn.setAttribute('aria-pressed', state ? 'true' : 'false');
      return;
    }
    const user = await getCurrentUser();
    if (!user) {
      toast('Đăng nhập để lưu xe yêu thích', 'info');
      setTimeout(() => { window.location.href = loginUrl(); }, 800);
      return;
    }
    const id = Number(favBtn.dataset.fav);
    const on = favBtn.getAttribute('aria-pressed') === 'true';
    favBtn.setAttribute('aria-pressed', on ? 'false' : 'true');
    try {
      if (on) await del(`/favorites/${id}`);
      else await post(`/favorites/${id}`);
      toast(on ? 'Đã bỏ khỏi xe yêu thích' : 'Đã lưu vào xe yêu thích', 'success', 2000);
    } catch (err) {
      favBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      toastError(err);
    }
  });
  document.addEventListener('compare:changed', (ev) => {
    container.querySelectorAll('[data-compare]').forEach((b) => {
      b.setAttribute('aria-pressed', ev.detail.includes(Number(b.dataset.compare)) ? 'true' : 'false');
    });
  });
}
