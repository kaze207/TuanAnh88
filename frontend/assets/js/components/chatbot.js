// Trợ lý hỏi đáp nổi ở góc màn hình
import { escapeHtml, safeUrl, formatPrice, carUrl } from '../core/utils.js';
import { icon } from '../core/icons.js';
import { post } from '../core/api.js';

const SUGGESTIONS = ['SUV dưới 900 triệu', 'Xe điện tầm 500 triệu', 'Xe 7 chỗ ở Cầu Giấy', 'Showroom ở đâu?', 'Mẹo giao dịch an toàn'];

export function mountChatbot() {
  if (document.querySelector('.chatbot-fab')) return;
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'chatbot-fab';
  fab.setAttribute('aria-label', 'Mở trợ lý hỏi đáp');
  fab.innerHTML = icon('bot');
  const panel = document.createElement('section');
  panel.className = 'chatbot-panel';
  panel.setAttribute('aria-label', 'Trợ lý TUAN ANH 88');
  panel.innerHTML = `
    <header><strong>${icon('bot')} Trợ lý TUAN ANH 88</strong><button type="button" class="icon-btn" data-close aria-label="Đóng">${icon('x')}</button></header>
    <div class="chatbot-log" aria-live="polite">
      <div class="bubble bot">Xin chào! Bạn cần tìm xe thế nào tại Hà Nội? Hãy nói ngân sách, kiểu xe hoặc khu vực, ví dụ "SUV dưới 900 triệu ở Cầu Giấy".</div>
    </div>
    <div class="chatbot-suggest">${SUGGESTIONS.map((s) => `<button type="button" class="chip" data-suggest>${escapeHtml(s)}</button>`).join('')}</div>
    <form class="chatbot-form"><input class="input" name="message" maxlength="300" placeholder="Nhập câu hỏi..." aria-label="Câu hỏi" autocomplete="off" required>
      <button class="btn icon" aria-label="Gửi">${icon('send')}</button></form>`;
  document.body.append(fab, panel);
  const log = panel.querySelector('.chatbot-log');
  const form = panel.querySelector('form');

  const toggle = (open) => {
    panel.classList.toggle('open', open);
    fab.setAttribute('aria-expanded', String(open));
    if (open) form.message.focus();
  };
  fab.addEventListener('click', () => toggle(!panel.classList.contains('open')));
  panel.querySelector('[data-close]').addEventListener('click', () => toggle(false));

  const add = (cls, html) => {
    const b = document.createElement('div');
    b.className = `bubble ${cls}`;
    b.innerHTML = html;
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  };

  async function ask(text) {
    add('me', escapeHtml(text));
    const pending = add('bot', 'Đang tìm...');
    try {
      const r = await post('/chatbot', { message: text });
      pending.innerHTML = `${escapeHtml(r.reply)}
        ${r.cars && r.cars.length ? r.cars.map((c) => `<a class="mini-car" href="${escapeHtml(carUrl(c))}"><img src="${escapeHtml(safeUrl(c.thumbnailUrl, '/assets/img/car-placeholder.svg'))}" alt=""><span><strong class="clamp-2">${escapeHtml(c.title)}</strong><span class="price">${escapeHtml(formatPrice(c.price))}</span> · ${escapeHtml(c.districtName ? `${c.districtName}, Hà Nội` : (c.provinceName || 'Hà Nội'))}</span></a>`).join('') : ''}
        ${r.links && r.links.length ? `<div class="links">${r.links.map((l) => `<a class="chip" href="${escapeHtml(safeUrl(l.url, '/'))}">${escapeHtml(l.label)}</a>`).join('')}</div>` : ''}`;
    } catch (err) {
      pending.textContent = err.message;
    }
    log.scrollTop = log.scrollHeight;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = form.message.value.trim();
    if (!text) return;
    form.message.value = '';
    ask(text);
  });
  panel.querySelectorAll('[data-suggest]').forEach((b) => b.addEventListener('click', () => ask(b.textContent)));
}
