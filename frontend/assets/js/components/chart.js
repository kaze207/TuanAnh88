// Biểu đồ SVG tự vẽ (không dùng thư viện): cột đứng, thanh ngang, đường; có chú thích khi rê chuột.
// Mỗi biểu đồ một chuỗi số liệu, một màu navy; chữ dùng màu chữ, không dùng màu của cột.
import { escapeHtml } from '../core/utils.js';

const INK = '#111827';
const INK_2 = '#4b5563';
const GRID = '#e5e9f0';
const MARK = '#2552a8';
const MARK_HOVER = '#13306b';

// Mức trần đẹp cho trục; với số đếm nguyên thì làm tròn để mỗi vạch chia cũng là số nguyên
function niceMax(v, intervals = 2, integer = false) {
  if (v <= 0) return integer ? intervals : 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  const max = step * p;
  return integer ? Math.ceil(max / intervals) * intervals : max;
}

// Chừa đủ chỗ bên trái cho nhãn trục dài nhất (cỡ chữ 11, khoảng 6,2 điểm ảnh mỗi ký tự)
function axisWidth(ticks, format) {
  const longest = Math.max(...ticks.map((t) => String(format(t, true)).length));
  return Math.min(120, Math.max(36, Math.round(longest * 6.2 + 14)));
}

function tooltip(container) {
  let tip = container.querySelector('.chart-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.setAttribute('role', 'status');
    container.appendChild(tip);
  }
  return tip;
}

function showTip(container, tip, html, x, y) {
  tip.innerHTML = html;
  tip.style.display = 'block';
  const w = tip.offsetWidth;
  const left = Math.min(Math.max(x - w / 2, 0), container.clientWidth - w);
  tip.style.left = `${left}px`;
  tip.style.top = `${Math.max(y - tip.offsetHeight - 10, 0)}px`;
}

function observe(container, draw) {
  draw();
  if ('ResizeObserver' in window) {
    let last = container.clientWidth;
    new ResizeObserver(() => {
      if (Math.abs(container.clientWidth - last) > 8) {
        last = container.clientWidth;
        draw();
      }
    }).observe(container);
  }
}

/** Cột đứng: labels[], values[], format(v) */
export function columnChart(container, { labels, values, format = String, height = 240 }) {
  container.classList.add('chart');
  observe(container, () => {
    const W = Math.max(container.clientWidth, 280);
    const H = height;
    const max = niceMax(Math.max(...values, 0), 2, values.every(Number.isInteger));
    const ticks = [0, 0.5, 1].map((f) => max * f);
    const pad = { l: axisWidth(ticks, format), r: 8, t: 16, b: 36 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const band = iw / Math.max(values.length, 1);
    const bw = Math.min(40, band * 0.6);
    const bars = values.map((v, i) => {
      const h = max ? (v / max) * ih : 0;
      const x = pad.l + band * i + (band - bw) / 2;
      const y = pad.t + ih - h;
      const r = Math.min(4, h);
      const d = h > 0 ? `M${x},${pad.t + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${pad.t + ih} Z` : '';
      return `<g class="mark" data-i="${i}"><rect x="${pad.l + band * i}" y="${pad.t}" width="${band}" height="${ih}" fill="transparent"/>${d ? `<path d="${d}" fill="${MARK}"/>` : ''}</g>`;
    }).join('');
    const xLabels = labels.map((l, i) => `<text x="${pad.l + band * i + band / 2}" y="${H - 12}" text-anchor="middle" font-size="11" fill="${INK_2}">${escapeHtml(l)}</text>`).join('');
    const grid = ticks.map((t) => {
      const y = pad.t + ih - (max ? (t / max) * ih : 0);
      return `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="${GRID}"/><text x="${pad.l - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="${INK_2}">${escapeHtml(format(t, true))}</text>`;
    }).join('');
    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Biểu đồ cột">${grid}${bars}${xLabels}</svg>`;
    const tip = tooltip(container);
    container.querySelectorAll('.mark').forEach((g) => {
      const i = Number(g.dataset.i);
      g.addEventListener('mousemove', (e) => {
        const rect = container.getBoundingClientRect();
        const p = g.querySelector('path');
        if (p) p.setAttribute('fill', MARK_HOVER);
        showTip(container, tip, `<strong>${escapeHtml(labels[i])}</strong><br>${escapeHtml(format(values[i]))}`, e.clientX - rect.left, e.clientY - rect.top);
      });
      g.addEventListener('mouseleave', () => {
        const p = g.querySelector('path');
        if (p) p.setAttribute('fill', MARK);
        tip.style.display = 'none';
      });
    });
  });
}

/** Thanh ngang có nhãn giá trị ở cuối thanh: items = [{ label, value, note }] */
export function barList(container, { items, format = String, emptyText = 'Chưa có dữ liệu' }) {
  container.classList.add('chart');
  if (!items.length) {
    container.innerHTML = `<p class="muted small">${escapeHtml(emptyText)}</p>`;
    return;
  }
  const max = Math.max(...items.map((i) => i.value), 1);
  container.innerHTML = `<div class="bar-list">${items.map((it) => `
    <div class="bar-row" title="${escapeHtml(`${it.label}: ${format(it.value)}${it.note ? ` (${it.note})` : ''}`)}">
      <div class="bar-label truncate">${escapeHtml(it.label)}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.max((it.value / max) * 100, 1.5)}%"></div></div>
      <div class="bar-value">${escapeHtml(format(it.value))}${it.note ? `<span class="subtle"> · ${escapeHtml(it.note)}</span>` : ''}</div>
    </div>`).join('')}</div>`;
}

/** Đường theo thời gian/năm: labels[], values[] với đường dóng và chú thích khi rê chuột */
export function lineChart(container, { labels, values, format = String, height = 260 }) {
  container.classList.add('chart');
  observe(container, () => {
    const W = Math.max(container.clientWidth, 280);
    const H = height;
    const max = niceMax(Math.max(...values, 0), 4, values.every(Number.isInteger));
    const pad = { l: axisWidth([0, 0.25, 0.5, 0.75, 1].map((f) => max * f), format), r: 16, t: 16, b: 36 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const n = values.length;
    const x = (i) => pad.l + (n <= 1 ? iw / 2 : (iw * i) / (n - 1));
    const y = (v) => pad.t + ih - (max ? (v / max) * ih : 0);
    const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => max * f);
    const grid = ticks.map((t) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}" stroke="${GRID}"/><text x="${pad.l - 8}" y="${y(t) + 4}" text-anchor="end" font-size="11" fill="${INK_2}">${escapeHtml(format(t, true))}</text>`).join('');
    const step = Math.ceil(n / Math.max(Math.floor(iw / 56), 1));
    const xLabels = labels.map((l, i) => (i % step === 0 || i === n - 1 ? `<text x="${x(i)}" y="${H - 12}" text-anchor="middle" font-size="11" fill="${INK_2}">${escapeHtml(l)}</text>` : '')).join('');
    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Biểu đồ đường">
      ${grid}<polyline points="${points}" fill="none" stroke="${MARK}" stroke-width="2" stroke-linejoin="round"/>
      ${values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${MARK}" stroke="#fff" stroke-width="2"/>`).join('')}
      <line class="cross" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ih}" stroke="${INK}" stroke-opacity=".25" style="display:none"/>
      <rect class="hit" x="${pad.l}" y="${pad.t}" width="${iw}" height="${ih}" fill="transparent"/>${xLabels}</svg>`;
    const tip = tooltip(container);
    const svg = container.querySelector('svg');
    const cross = svg.querySelector('.cross');
    svg.querySelector('.hit').addEventListener('mousemove', (e) => {
      const rect = svg.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * W;
      const i = Math.min(n - 1, Math.max(0, Math.round(((px - pad.l) / iw) * (n - 1))));
      cross.setAttribute('x1', x(i));
      cross.setAttribute('x2', x(i));
      cross.style.display = 'block';
      showTip(container, tip, `<strong>${escapeHtml(labels[i])}</strong><br>${escapeHtml(format(values[i]))}`, (x(i) / W) * rect.width, (y(values[i]) / H) * rect.height);
    });
    svg.querySelector('.hit').addEventListener('mouseleave', () => {
      cross.style.display = 'none';
      tip.style.display = 'none';
    });
  });
}
