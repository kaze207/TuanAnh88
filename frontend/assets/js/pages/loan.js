import { initPage } from '../components/page.js';
import { calculateLoan } from '../components/loan-calc.js';
import { qs, formatMoney, formatPrice, escapeHtml } from '../core/utils.js';

function update() {
  const f = qs('#loan-form');
  const price = Math.max(0, Number(f.price.value) || 0) * 1e6;
  const downPercent = Number(f.downPercent.value);
  const down = Math.round(price * downPercent / 100);
  qs('#l-down-label').textContent = `${downPercent}% (${formatPrice(down)})`;
  const r = calculateLoan({ price, downPayment: down, annualRate: Number(f.rate.value) || 0, months: Number(f.months.value), method: f.method.value });
  const declining = f.method.value === 'declining';
  qs('#loan-result').innerHTML = price <= 0 ? '<p class="muted mb-0">Nhập giá xe để xem kết quả.</p>' : `
    <div class="small muted">${declining ? 'Tháng đầu tiên phải trả' : 'Mỗi tháng phải trả'}</div>
    <div class="big">${escapeHtml(formatMoney(r.firstPayment))}</div>
    ${declining ? `<div class="small muted">Giảm dần đến ${escapeHtml(formatMoney(r.lastPayment))} ở tháng cuối</div>` : ''}
    <div class="stat-grid mt-4">
      <div class="stat"><div class="label">Số tiền vay</div><div class="value">${escapeHtml(formatPrice(r.principal))}</div></div>
      <div class="stat"><div class="label">Tổng tiền lãi</div><div class="value">${escapeHtml(formatPrice(r.totalInterest))}</div></div>
      <div class="stat"><div class="label">Tổng phải trả ngân hàng</div><div class="value">${escapeHtml(formatPrice(r.totalPayment))}</div></div>
    </div>
    <p class="small subtle mt-4 mb-0">Công thức dư nợ giảm dần: tiền gốc mỗi tháng = số tiền vay chia số tháng; tiền lãi = dư nợ còn lại nhân lãi suất năm chia 12. Trả góp đều: số tiền mỗi tháng = vay × lãi tháng ÷ (1 − (1 + lãi tháng) mũ âm số tháng).</p>`;
  qs('#loan-schedule').innerHTML = `<thead><tr><th>Tháng</th><th class="text-right">Tiền gốc</th><th class="text-right">Tiền lãi</th><th class="text-right">Tổng trả</th><th class="text-right">Dư nợ còn lại</th></tr></thead>
    <tbody>${r.schedule.map((s) => `<tr><td>${s.month}</td><td class="text-right">${formatMoney(s.principal)}</td><td class="text-right">${formatMoney(s.interest)}</td><td class="text-right bold">${formatMoney(s.payment)}</td><td class="text-right">${formatMoney(s.balance)}</td></tr>`).join('')}</tbody>`;
}

(async () => {
  await initPage({ active: 'loan' });
  const price = Number(new URLSearchParams(window.location.search).get('price'));
  if (price > 0) qs('#loan-form').price.value = Math.round(price / 1e6);
  qs('#loan-form').addEventListener('input', update);
  qs('#loan-form').addEventListener('submit', (e) => e.preventDefault());
  update();
})();
