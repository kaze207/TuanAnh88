// Trang tìm kiếm: từ khóa, lọc theo hãng, dòng, giá, năm, số km, nhiên liệu, hộp số, khu vực; sắp xếp; phân trang
import { initPage } from '../components/page.js';
import { carCardHtml, bindCarCardActions } from '../components/car-card.js';
import { get } from '../core/api.js';
import { escapeHtml, qs, qsa, getQuery, setQuery, formatNumber, formatPrice, debounce } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { errorState, emptyState, skeletonCards, renderPagination } from '../core/ui.js';

const FILTER_KEYS = ['q', 'brandId', 'modelId', 'bodyTypeId', 'fuelTypeId', 'transmissionId', 'districtId', 'origin', 'priceMin', 'priceMax', 'yearMin', 'yearMax', 'mileageMax', 'sort', 'page'];
let catalog = null;
let state = {};

const opts = (list, selected, placeholder) => `<option value="">${placeholder}</option>${list.map((x) => `<option value="${x.id}" ${String(x.id) === String(selected) ? 'selected' : ''}>${escapeHtml(x.name)}</option>`).join('')}`;

function fillForm() {
  const f = qs('#filter-form');
  f.q.value = state.q || '';
  f.brandId.innerHTML = opts(catalog.brands, state.brandId, 'Tất cả hãng');
  fillModels();
  f.bodyTypeId.innerHTML = opts(catalog.bodyTypes, state.bodyTypeId, 'Tất cả kiểu dáng');
  f.fuelTypeId.innerHTML = opts(catalog.fuelTypes, state.fuelTypeId, 'Tất cả nhiên liệu');
  f.transmissionId.innerHTML = opts(catalog.transmissions, state.transmissionId, 'Tất cả hộp số');
  f.districtId.innerHTML = opts(catalog.districts || [], state.districtId, 'Toàn Hà Nội');
  f.origin.value = state.origin || '';
  f.priceMin.value = state.priceMin ? Number(state.priceMin) / 1e6 : '';
  f.priceMax.value = state.priceMax ? Number(state.priceMax) / 1e6 : '';
  f.yearMin.value = state.yearMin || '';
  f.yearMax.value = state.yearMax || '';
  f.mileageMax.value = state.mileageMax || '';
  qs('#sort').value = state.sort || 'newest';
}

function fillModels() {
  const f = qs('#filter-form');
  const brandId = f.brandId.value || state.brandId;
  const models = brandId ? catalog.models.filter((m) => String(m.brandId) === String(brandId)) : [];
  f.modelId.innerHTML = opts(models, state.modelId, brandId ? 'Tất cả dòng xe' : 'Chọn hãng trước');
  f.modelId.disabled = !brandId;
}

function readForm() {
  const f = qs('#filter-form');
  const num = (v, mul = 1) => (v === '' || v === null || Number.isNaN(Number(v)) ? '' : Math.round(Number(v) * mul));
  return {
    q: f.q.value.trim(),
    brandId: f.brandId.value,
    modelId: f.brandId.value ? f.modelId.value : '',
    bodyTypeId: f.bodyTypeId.value,
    fuelTypeId: f.fuelTypeId.value,
    transmissionId: f.transmissionId.value,
    districtId: f.districtId.value,
    origin: f.origin.value,
    priceMin: num(f.priceMin.value, 1e6),
    priceMax: num(f.priceMax.value, 1e6),
    yearMin: num(f.yearMin.value),
    yearMax: num(f.yearMax.value),
    mileageMax: num(f.mileageMax.value),
    sort: qs('#sort').value,
  };
}

function nameOf(list, id) {
  const x = list.find((i) => String(i.id) === String(id));
  return x ? x.name : '';
}

function renderActiveFilters() {
  const chips = [];
  const add = (key, label) => chips.push(`<button type="button" class="chip" data-remove="${key}">${escapeHtml(label)} ${icon('x')}</button>`);
  if (state.q) add('q', `Từ khóa: ${state.q}`);
  if (state.brandId) add('brandId', nameOf(catalog.brands, state.brandId));
  if (state.modelId) add('modelId', nameOf(catalog.models, state.modelId));
  if (state.bodyTypeId) add('bodyTypeId', nameOf(catalog.bodyTypes, state.bodyTypeId));
  if (state.fuelTypeId) add('fuelTypeId', nameOf(catalog.fuelTypes, state.fuelTypeId));
  if (state.transmissionId) add('transmissionId', nameOf(catalog.transmissions, state.transmissionId));
  if (state.districtId) add('districtId', `${nameOf(catalog.districts || [], state.districtId)}, Hà Nội`);
  if (state.origin) add('origin', state.origin === 'IMPORTED' ? 'Nhập khẩu' : 'Lắp ráp trong nước');
  if (state.priceMin) add('priceMin', `Từ ${formatPrice(state.priceMin)}`);
  if (state.priceMax) add('priceMax', `Đến ${formatPrice(state.priceMax)}`);
  if (state.yearMin) add('yearMin', `Từ năm ${state.yearMin}`);
  if (state.yearMax) add('yearMax', `Đến năm ${state.yearMax}`);
  if (state.mileageMax) add('mileageMax', `Dưới ${formatNumber(state.mileageMax)} km`);
  const box = qs('#active-filters');
  box.innerHTML = chips.length ? `${chips.join('')}<button type="button" class="btn ghost sm" data-clear-all>Xóa tất cả</button>` : '';
}

async function search() {
  const list = qs('#results');
  list.innerHTML = skeletonCards(6);
  qs('#result-count').textContent = 'Đang tìm...';
  setQuery(state);
  renderActiveFilters();
  try {
    const query = { ...state, pageSize: 12 };
    const data = await get('/cars', query);
    qs('#result-count').textContent = `${formatNumber(data.pagination.total)} xe phù hợp`;
    list.innerHTML = data.items.length
      ? data.items.map((c) => carCardHtml(c)).join('')
      : emptyState({ iconName: 'search', title: 'Không tìm thấy xe phù hợp', text: 'Thử bỏ bớt điều kiện lọc hoặc dùng từ khóa ngắn hơn, ví dụ tên dòng xe.', actionHtml: '<button class="btn secondary" data-clear-all>Xóa bộ lọc</button>' });
    renderPagination(qs('#pagination'), data.pagination, (p) => {
      state.page = p;
      search();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  } catch (err) {
    qs('#result-count').textContent = '';
    list.innerHTML = errorState(err, 'retry');
    const retry = qs('#retry');
    if (retry) retry.onclick = search;
  }
}

function applyForm() {
  state = { ...readForm(), page: 1 };
  if (state.priceMin && state.priceMax && Number(state.priceMin) > Number(state.priceMax)) {
    [state.priceMin, state.priceMax] = [state.priceMax, state.priceMin];
  }
  if (state.yearMin && state.yearMax && Number(state.yearMin) > Number(state.yearMax)) {
    [state.yearMin, state.yearMax] = [state.yearMax, state.yearMin];
  }
  fillForm();
  qs('#filters').classList.remove('open');
  search();
}

(async () => {
  await initPage({ active: 'cars' });
  const q = getQuery();
  state = Object.fromEntries(FILTER_KEYS.filter((k) => q[k]).map((k) => [k, q[k]]));
  if (!state.page) state.page = 1;
  try {
    catalog = await get('/catalog');
  } catch (err) {
    qs('#results').innerHTML = errorState(err);
    return;
  }
  fillForm();
  const form = qs('#filter-form');
  form.addEventListener('submit', (e) => { e.preventDefault(); applyForm(); });
  form.brandId.addEventListener('change', () => { state.modelId = ''; fillModels(); });
  ['brandId', 'modelId', 'bodyTypeId', 'fuelTypeId', 'transmissionId', 'districtId', 'origin'].forEach((n) => {
    form[n].addEventListener('change', () => { if (window.innerWidth > 960) applyForm(); });
  });
  form.q.addEventListener('input', debounce(() => { if (window.innerWidth > 960) applyForm(); }, 500));
  qs('#sort').addEventListener('change', () => { state.sort = qs('#sort').value; state.page = 1; search(); });
  qs('#reset-filters').addEventListener('click', () => { state = { page: 1 }; fillForm(); search(); });
  qs('.filter-toggle').addEventListener('click', () => qs('#filters').classList.add('open'));
  qs('.close-mobile').addEventListener('click', () => qs('#filters').classList.remove('open'));
  document.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      delete state[rm.dataset.remove];
      if (rm.dataset.remove === 'brandId') delete state.modelId;
      state.page = 1;
      fillForm();
      search();
    }
    if (e.target.closest('[data-clear-all]')) {
      state = { page: 1 };
      fillForm();
      search();
    }
  });
  bindCarCardActions(qs('#results'));
  qsa('[data-year]').forEach((el) => { el.max = new Date().getFullYear() + 1; });
  search();
})();
