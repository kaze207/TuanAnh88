// Danh sách xe chọn để so sánh (tối đa 3), lưu trong trình duyệt
import { MAX_COMPARE } from '../core/config.js';
import { toast } from '../core/ui.js';
import { icon } from '../core/icons.js';

const KEY = 'carmarket.compare';

export function getCompareIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(ids) ? ids.filter((n) => Number.isInteger(n) && n > 0).slice(0, MAX_COMPARE) : [];
  } catch (err) {
    return [];
  }
}

function save(ids) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch (err) {
    // trình duyệt chặn lưu trữ: bỏ qua
  }
  renderCompareBar();
  document.dispatchEvent(new CustomEvent('compare:changed', { detail: ids }));
}

export function toggleCompare(id) {
  const ids = getCompareIds();
  if (ids.includes(id)) {
    save(ids.filter((x) => x !== id));
    return false;
  }
  if (ids.length >= MAX_COMPARE) {
    toast(`Chỉ so sánh tối đa ${MAX_COMPARE} xe. Hãy bỏ bớt một xe trước.`, 'warning');
    return null;
  }
  save([...ids, id]);
  toast('Đã thêm vào danh sách so sánh', 'success', 2000);
  return true;
}

export function removeCompare(id) {
  save(getCompareIds().filter((x) => x !== id));
}

export function clearCompare() {
  save([]);
}

export function renderCompareBar() {
  let bar = document.getElementById('compare-bar');
  const ids = getCompareIds();
  if (!ids.length || window.location.pathname.startsWith('/compare')) {
    if (bar) bar.remove();
    document.body.classList.remove('has-compare');
    return;
  }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'compare-bar';
    bar.className = 'compare-bar';
    document.body.appendChild(bar);
  }
  document.body.classList.add('has-compare');
  bar.innerHTML = `${icon('scale')}<span>Đã chọn <strong>${ids.length}/${MAX_COMPARE}</strong> xe để so sánh</span>
    <a class="btn secondary sm" href="/compare.html">So sánh ngay</a>
    <button type="button" class="btn ghost sm" data-clear>Bỏ chọn</button>`;
  bar.querySelector('[data-clear]').onclick = () => clearCompare();
}
