import { initPage } from '../components/page.js';
import { columnChart, barList, lineChart } from '../components/chart.js';
import { get } from '../core/api.js';
import { qs, escapeHtml, formatPrice, formatNumber, formatKm } from '../core/utils.js';
import { errorState } from '../core/ui.js';

const short = (v, axis) => (axis ? (v >= 1e9 ? `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ` : `${Math.round(v / 1e6)} triệu`) : formatPrice(v));

async function setupEstimate() {
  const catalog = await get('/catalog');
  const brand = qs('#e-brand');
  const model = qs('#e-model');
  brand.innerHTML = `<option value="">Chọn hãng</option>${catalog.brands.map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join('')}`;
  const fillModels = () => {
    const list = catalog.models.filter((m) => String(m.brandId) === brand.value);
    model.innerHTML = `<option value="">Chọn dòng xe</option>${list.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('')}`;
  };
  brand.addEventListener('change', fillModels);
  fillModels();
  const year = qs('#e-year');
  year.max = new Date().getFullYear() + 1;
  year.value = new Date().getFullYear() - 4;
  qs('#estimate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const box = qs('#estimate-result');
    if (!model.value) { box.innerHTML = '<p class="error-text">Vui lòng chọn hãng và dòng xe</p>'; return; }
    try {
      const r = await get('/market/estimate', { modelId: model.value, year: year.value });
      box.innerHTML = r.sampleSize
        ? `<div class="alert info">Với <strong>${escapeHtml(r.model)}</strong> đời ${r.year - 1} đến ${r.year + 1} (${r.sampleSize} xe trên TUAN ANH 88): giá trung bình <strong>${escapeHtml(formatPrice(r.avgPrice))}</strong>, thấp nhất ${escapeHtml(formatPrice(r.minPrice))}, cao nhất ${escapeHtml(formatPrice(r.maxPrice))}, đi trung bình ${escapeHtml(formatKm(r.avgMileage))}.</div>`
        : `<div class="alert warning">Chưa đủ dữ liệu cho ${escapeHtml(r.model)} đời ${r.year}. Hãy thử năm khác hoặc dòng xe phổ biến hơn.</div>`;
    } catch (err) {
      box.innerHTML = `<p class="error-text">${escapeHtml(err.message)}</p>`;
    }
  });
}

(async () => {
  await initPage({ active: 'market' });
  setupEstimate().catch(() => {});
  try {
    const s = await get('/market/stats');
    qs('#market-summary').innerHTML = `
      <div class="stat"><div class="label">Số tin đăng được thống kê</div><div class="value">${formatNumber(s.summary.totalListings)}</div></div>
      <div class="stat"><div class="label">Giá trung bình</div><div class="value">${escapeHtml(s.summary.avgPrice ? formatPrice(s.summary.avgPrice) : 'Chưa có')}</div></div>
      <div class="stat"><div class="label">Số km trung bình</div><div class="value">${escapeHtml(s.summary.avgMileage ? formatKm(s.summary.avgMileage) : 'Chưa có')}</div></div>
      <div class="stat"><div class="label">Năm sản xuất trung bình</div><div class="value">${escapeHtml(s.summary.avgYear || 'Chưa có')}</div></div>`;
    lineChart(qs('#chart-year'), { labels: s.byYear.map((r) => String(r.year)), values: s.byYear.map((r) => r.avgPrice), format: short });
    columnChart(qs('#chart-buckets'), { labels: s.priceBuckets.map((b) => b.label.replace(' triệu', '').replace(' tỷ', ' tỷ')), values: s.priceBuckets.map((b) => b.total), format: (v) => `${formatNumber(Math.round(v))} xe` });
    barList(qs('#chart-brand'), { items: s.byBrand.map((b) => ({ label: b.name, value: b.avgPrice, note: `${b.total} xe` })), format: formatPrice });
    barList(qs('#chart-body'), { items: s.byBodyType.map((b) => ({ label: b.name, value: b.total, note: `trung bình ${formatPrice(b.avgPrice)}` })), format: (v) => `${v} xe` });
    barList(qs('#chart-fuel'), { items: s.byFuel.map((b) => ({ label: b.name, value: b.total, note: `trung bình ${formatPrice(b.avgPrice)}` })), format: (v) => `${v} xe` });
    barList(qs('#chart-province'), { items: (s.byDistrict || []).map((b) => ({ label: b.name, value: b.total })), format: (v) => `${v} xe` });
  } catch (err) {
    qs('#market-summary').innerHTML = errorState(err);
  }
})();
