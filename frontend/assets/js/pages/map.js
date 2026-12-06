// Tìm xe theo bản đồ Hà Nội (thư viện Leaflet lưu sẵn trong dự án, nền bản đồ OpenStreetMap)
import { initPage } from '../components/page.js';
import { carCardHtml, bindCarCardActions } from '../components/car-card.js';
import { get } from '../core/api.js';
import { escapeHtml, qs, formatPrice } from '../core/utils.js';
import { errorState, skeletonCards } from '../core/ui.js';

let map = null;
const markers = {};

function areaKey(a) {
  return a.districtId ? String(a.districtId) : 'all';
}

async function showArea(a) {
  const key = areaKey(a);
  document.querySelectorAll('.map-province').forEach((b) => b.classList.toggle('active', b.dataset.key === key));
  qs('#map-cars-title').textContent = a.districtId ? `Xe tại ${a.districtName}, Hà Nội` : 'Xe tại Hà Nội';
  qs('#map-cars-more').href = a.districtId ? `/cars.html?districtId=${a.districtId}` : '/cars.html';
  const box = qs('#map-cars');
  box.innerHTML = skeletonCards(4);
  try {
    const query = a.districtId ? { districtId: a.districtId, pageSize: 8 } : { pageSize: 8 };
    const data = await get('/cars', query);
    box.innerHTML = data.items.map((c) => carCardHtml(c)).join('');
    bindCarCardActions(box);
  } catch (err) {
    box.innerHTML = errorState(err);
  }
  if (map && markers[key]) {
    map.setView([a.lat, a.lng], a.districtId ? 12 : 11, { animate: true });
    markers[key].openPopup();
  }
}

(async () => {
  await initPage({ active: 'map' });
  let center = { name: 'Hà Nội', lat: 21.0285, lng: 105.8542 };
  let areas = [];
  try {
    const summary = await get('/cars/map-summary');
    if (summary.center) center = summary.center;
    areas = summary.areas || [];
  } catch (err) {
    qs('#province-list').innerHTML = errorState(err);
    return;
  }
  qs('#province-list').innerHTML = areas.length
    ? areas.map((a) => `<button type="button" class="map-province" data-key="${areaKey(a)}"><span>${escapeHtml(a.districtName)}</span><span class="badge navy">${a.carCount} xe</span></button>`).join('')
    : '<p class="card-body muted">Chưa có xe nào đang bán tại Hà Nội.</p>';
  qs('#province-list').addEventListener('click', (e) => {
    const b = e.target.closest('.map-province');
    if (b) showArea(areas.find((a) => areaKey(a) === b.dataset.key));
  });

  if (!window.L) {
    qs('#map').innerHTML = '<div class="empty">Không tải được bản đồ Hà Nội. Bạn vẫn có thể chọn khu vực ở danh sách bên cạnh.</div>';
  } else {
    map = window.L.map('map', { scrollWheelZoom: false }).setView([center.lat, center.lng], 11);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; Những người đóng góp OpenStreetMap',
    }).addTo(map);
    const max = Math.max(...areas.map((a) => a.carCount), 1);
    areas.forEach((a) => {
      const key = areaKey(a);
      const radius = 8 + Math.sqrt(a.carCount / max) * 20;
      const marker = window.L.circleMarker([a.lat, a.lng], { radius, color: '#ffffff', weight: 2, fillColor: '#2552a8', fillOpacity: 0.8 }).addTo(map);
      const popup = document.createElement('div');
      const moreUrl = a.districtId ? `/cars.html?districtId=${a.districtId}` : '/cars.html';
      popup.innerHTML = `<strong>${escapeHtml(a.districtName)}</strong><br>${a.carCount} xe đang bán<br>Giá từ ${escapeHtml(formatPrice(a.minPrice))} đến ${escapeHtml(formatPrice(a.maxPrice))}<br><a href="${moreUrl}">Xem danh sách</a>`;
      marker.bindPopup(popup);
      marker.bindTooltip(`${a.districtName}: ${a.carCount} xe`);
      marker.on('click', () => showArea(a));
      markers[key] = marker;
    });
  }
  if (areas[0]) showArea(areas[0]);
})();
