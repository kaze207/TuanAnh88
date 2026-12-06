import { initPage } from '../components/page.js';
import { carCardHtml, bindCarCardActions } from '../components/car-card.js';
import { get } from '../core/api.js';
import { escapeHtml, qs, formatNumber, formatPrice } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { errorState, emptyState, skeletonCards } from '../core/ui.js';

const PRICE_RANGES = [
  ['Dưới 300 triệu', '', 300000000],
  ['300 - 500 triệu', 300000000, 500000000],
  ['500 - 700 triệu', 500000000, 700000000],
  ['700 triệu - 1 tỷ', 700000000, 1000000000],
  ['1 - 1,5 tỷ', 1000000000, 1500000000],
  ['Trên 1,5 tỷ', 1500000000, ''],
];
const BODY_ICONS = { SEDAN: 'car', SUV: 'car', CROSSOVER: 'car', HATCHBACK: 'car', MPV: 'users', PICKUP: 'tag', COUPE: 'car', CONVERTIBLE: 'car', VAN: 'users' };

function initHeroVideo() {
  const heroVideo = qs('#hero-video');
  const toggleBtn = qs('#video-toggle');
  const toggleIcon = qs('#video-toggle-icon');
  if (!heroVideo) return;

  const videos = [
    new URL('../../video/showroom-1.mp4', import.meta.url).href,
    new URL('../../video/showroom-2.mp4', import.meta.url).href,
    new URL('../../video/showroom-3.mp4', import.meta.url).href,
  ];
  let current = 0;
  let errorCount = 0;

  heroVideo.muted = true;
  heroVideo.playsInline = true;
  heroVideo.src = videos[0];
  heroVideo.load();
  heroVideo.play().catch(() => {});

  const playNext = () => {
    current = (current + 1) % videos.length;
    heroVideo.src = videos[current];
    heroVideo.load();
    heroVideo.play().catch(() => {});
  };

  heroVideo.addEventListener('playing', () => {
    errorCount = 0;
    if (toggleIcon) toggleIcon.textContent = '||';
  });

  heroVideo.addEventListener('ended', playNext);

  heroVideo.addEventListener('error', () => {
    errorCount += 1;
    if (errorCount < videos.length) playNext();
  });

  if (toggleBtn && toggleIcon) {
    toggleBtn.addEventListener('click', () => {
      if (heroVideo.paused) {
        heroVideo.play().catch(() => {});
        toggleIcon.textContent = '||';
      } else {
        heroVideo.pause();
        toggleIcon.textContent = '▶';
      }
    });
  }
}

async function loadCatalog() {
  const catalog = await get('/catalog');
  const brandSel = qs('#hs-brand');
  brandSel.innerHTML = `<option value="">Tất cả hãng</option>${catalog.brands.map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join('')}`;
  qs('#hs-district').innerHTML = `<option value="">Toàn Hà Nội</option>${(catalog.districts || []).map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('')}`;
  qs('#hs-price').innerHTML = `<option value="">Mọi mức giá</option>${PRICE_RANGES.map((r, i) => `<option value="${i}">${r[0]}</option>`).join('')}`;
  qs('#brand-strip').innerHTML = catalog.brands.filter((b) => b.carCount > 0)
    .map((b) => `<a class="chip" href="/cars.html?brandId=${b.id}">${escapeHtml(b.name)} <span class="count">${b.carCount}</span></a>`).join('')
    || '<p class="muted">Chưa có xe nào đang bán.</p>';
  qs('#body-types').innerHTML = catalog.bodyTypes.map((b) => `<a class="body-type" href="/cars.html?bodyTypeId=${b.id}">${icon(BODY_ICONS[b.code] || 'car')}${escapeHtml(b.name)}</a>`).join('');
  qs('#price-ranges').innerHTML = PRICE_RANGES.map(([label, min, max]) => `<a class="chip" href="/cars.html?${new URLSearchParams({ ...(min ? { priceMin: min } : {}), ...(max ? { priceMax: max } : {}) })}">${label}</a>`).join('');

  const sedan = catalog.bodyTypes.find((b) => b.code === 'SEDAN');
  const suv = catalog.bodyTypes.find((b) => b.code === 'SUV');
  if (sedan && qs('#tab-sedan')) qs('#tab-sedan').href = `/cars.html?bodyTypeId=${sedan.id}`;
  if (suv && qs('#tab-suv')) qs('#tab-suv').href = `/cars.html?bodyTypeId=${suv.id}`;
}

async function loadCars(containerId, query) {
  const box = qs(containerId);
  box.innerHTML = skeletonCards(query.pageSize);
  try {
    const data = await get('/cars', query);
    box.innerHTML = data.items.length
      ? data.items.map((c) => carCardHtml(c)).join('')
      : emptyState({ iconName: 'car', title: 'Chưa có xe nào đang bán', text: 'Showroom TUAN ANH 88 tại Hà Nội đang cập nhật thêm xe mới.' });
    bindCarCardActions(box);
    return data;
  } catch (err) {
    box.innerHTML = errorState(err);
    return null;
  }
}

async function loadStats() {
  try {
    const s = await get('/market/stats');
    qs('#stat-listings').textContent = formatNumber(s.summary.totalListings);
    qs('#stat-avg').textContent = s.summary.avgPrice ? formatPrice(s.summary.avgPrice) : 'Chưa có';
    qs('#stat-brands').textContent = formatNumber(s.byBrand.length);
  } catch (err) {
    qs('.hero-stats')?.classList.add('hidden');
  }
}

initHeroVideo();

(async () => {
  await initPage({ active: '' });
  qs('#hero-search')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    const params = new URLSearchParams();
    if (f.q.value.trim()) params.set('q', f.q.value.trim());
    if (f.brandId.value) params.set('brandId', f.brandId.value);
    if (f.districtId.value) params.set('districtId', f.districtId.value);
    if (f.price.value !== '') {
      const [, min, max] = PRICE_RANGES[Number(f.price.value)];
      if (min) params.set('priceMin', min);
      if (max) params.set('priceMax', max);
    }
    window.location.href = `/cars.html?${params}`;
  });
  await Promise.all([
    loadCatalog().catch(() => {}),
    loadCars('#newest', { sort: 'newest', pageSize: 8 }),
    loadCars('#popular', { sort: 'popular', pageSize: 4 }),
    loadStats(),
  ]);
})();
