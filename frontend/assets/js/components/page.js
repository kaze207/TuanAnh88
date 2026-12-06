// Khởi tạo khung chung cho mọi trang: đầu trang, chân trang, thanh so sánh, trợ lý
import { getCurrentUser, requireLogin } from '../core/auth.js';
import { renderHeader } from './header.js';
import { renderFooter } from './footer.js';
import { renderCompareBar } from './compare-store.js';
import { mountChatbot } from './chatbot.js';

// Trên điện thoại, bảng dữ liệu xếp thành từng thẻ: mỗi ô mang nhãn cột của nó
function labelTable(table) {
  const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
  if (!heads.length) return;
  table.classList.add('stack');
  table.querySelectorAll('tbody tr').forEach((tr) => {
    [...tr.children].forEach((td, i) => {
      if (td.hasAttribute('data-label')) return;
      td.setAttribute('data-label', heads[i] || '');
      // Gom nội dung ô vào một khối để nhãn cột và giá trị luôn nằm đúng hai cột
      const wrap = document.createElement('div');
      wrap.className = 'cell-val';
      while (td.firstChild) wrap.appendChild(td.firstChild);
      td.appendChild(wrap);
    });
  });
}

export function watchTables() {
  const scan = () => document.querySelectorAll('table.table:not(.no-stack)').forEach(labelTable);
  scan();
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scan(); });
  }).observe(document.body, { childList: true, subtree: true });
}

export async function initPage({ active = '', auth = false, chatbot = true } = {}) {
  const user = auth ? await requireLogin() : await getCurrentUser();
  renderHeader(user, active);
  renderFooter();
  renderCompareBar();
  if (chatbot) mountChatbot();
  watchTables();
  return user;
}
