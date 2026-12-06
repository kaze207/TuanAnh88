// Tin nhắn giữa người mua và người bán, nhận tin mới tức thì qua Socket.IO (dự phòng: tự tải lại mỗi 15 giây)
import { initDashboard } from '../../components/dashboard-layout.js';
import { get, post } from '../../core/api.js';
import { connectRealtime, onRealtime, emitRealtime } from '../../core/realtime.js';
import { escapeHtml, safeUrl, qs, avatarHtml, timeAgo, formatDateTime, formatPrice, carUrl } from '../../core/utils.js';
import { emptyState, errorState, toastError } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

let me = null;
let conversations = [];
let activeId = null;
let oldestId = null;
let hasMore = false;
let typingTimer = null;

function renderList() {
  const box = qs('#chat-list');
  box.innerHTML = conversations.length ? conversations.map((c) => `
    <button type="button" class="chat-item ${c.id === activeId ? 'active' : ''}" data-id="${c.id}">
      ${avatarHtml(c.otherName, c.otherAvatarUrl)}
      <div class="grow"><div class="row between"><span class="name truncate">${escapeHtml(c.otherName)}</span>${c.unreadCount ? `<span class="unread">${c.unreadCount}</span>` : ''}</div>
        <div class="last truncate">${escapeHtml(c.carTitle || '')}</div>
        <div class="last truncate">${c.lastMessage ? `${c.lastSenderId === me.id ? 'Bạn: ' : ''}${escapeHtml(c.lastMessage)}` : 'Chưa có tin nhắn'} · ${escapeHtml(timeAgo(c.lastMessageAt))}</div></div>
    </button>`).join('')
    : emptyState({ iconName: 'message', title: 'Chưa có cuộc trò chuyện', text: 'Mở trang chi tiết xe và bấm "Nhắn tin cho showroom".' });
}

function messageHtml(m) {
  return `<div class="msg ${m.senderId === me.id ? 'mine' : 'theirs'}" data-mid="${m.id}">${escapeHtml(m.content)}<span class="time">${escapeHtml(formatDateTime(m.createdAt))}</span></div>`;
}

async function openConversation(id) {
  activeId = id;
  qs('.chat').classList.add('has-active');
  renderList();
  const main = qs('#chat-main');
  main.innerHTML = '<div class="chat-body"><div class="skeleton skeleton-line"></div></div>';
  try {
    const data = await get(`/conversations/${id}/messages`, { limit: 30 });
    const c = data.conversation;
    const otherName = c.buyerId === me.id ? c.sellerName : c.buyerName;
    oldestId = data.messages.length ? data.messages[0].id : null;
    hasMore = data.hasMore;
    main.innerHTML = `
      <div class="chat-head">
        <button type="button" class="icon-btn chat-back" aria-label="Quay lại danh sách">${icon('chevronLeft')}</button>
        ${c.carId ? `<img src="${escapeHtml(safeUrl(c.carThumbnailUrl, '/assets/img/car-placeholder.svg'))}" alt="">` : ''}
        <div class="grow"><strong>${escapeHtml(otherName)}</strong>
          ${c.carId ? `<div class="small"><a href="${escapeHtml(carUrl({ id: c.carId, title: c.carTitle }))}">${escapeHtml(c.carTitle)}</a> · <span class="price">${escapeHtml(formatPrice(c.carPrice))}</span>${c.carStatus === 'SOLD' ? ' · Đã bán' : ''}</div>` : ''}</div>
      </div>
      <div class="chat-body" id="chat-body">${hasMore ? '<button class="btn ghost sm" id="load-older" type="button">Xem tin cũ hơn</button>' : ''}${data.messages.map(messageHtml).join('') || '<p class="muted small text-center">Hãy gửi lời chào đầu tiên.</p>'}</div>
      <div class="typing" id="typing"></div>
      <form class="chat-form" id="chat-form"><textarea class="textarea" name="content" rows="1" maxlength="2000" placeholder="Nhập tin nhắn, Enter để gửi" aria-label="Nội dung tin nhắn" required></textarea>
        <button class="btn icon" aria-label="Gửi">${icon('send')}</button></form>`;
    const body = qs('#chat-body');
    body.scrollTop = body.scrollHeight;
    const conv = conversations.find((x) => x.id === id);
    if (conv) { conv.unreadCount = 0; renderList(); }
    const form = qs('#chat-form');
    form.addEventListener('submit', (e) => { e.preventDefault(); send(form); });
    form.content.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(form); }
    });
    form.content.addEventListener('input', () => emitRealtime('typing', { conversationId: id }));
    qs('.chat-back', main).addEventListener('click', () => { qs('.chat').classList.remove('has-active'); activeId = null; renderList(); });
    const older = qs('#load-older');
    if (older) older.addEventListener('click', loadOlder);
    history.replaceState(null, '', `?c=${id}`);
  } catch (err) {
    main.innerHTML = errorState(err);
  }
}

async function loadOlder() {
  if (!oldestId) return;
  const body = qs('#chat-body');
  const before = body.scrollHeight;
  const data = await get(`/conversations/${activeId}/messages`, { before: oldestId, limit: 30 });
  qs('#load-older').remove();
  oldestId = data.messages.length ? data.messages[0].id : oldestId;
  body.insertAdjacentHTML('afterbegin', `${data.hasMore ? '<button class="btn ghost sm" id="load-older" type="button">Xem tin cũ hơn</button>' : ''}${data.messages.map(messageHtml).join('')}`);
  body.scrollTop = body.scrollHeight - before;
  const btn = qs('#load-older');
  if (btn) btn.addEventListener('click', loadOlder);
}

async function send(form) {
  const content = form.content.value.trim();
  if (!content) return;
  form.content.value = '';
  try {
    const m = await post(`/conversations/${activeId}/messages`, { content });
    appendMessage(m);
  } catch (err) {
    form.content.value = content;
    toastError(err);
  }
}

function appendMessage(m) {
  const body = qs('#chat-body');
  if (!body || m.conversationId !== activeId || body.querySelector(`[data-mid="${m.id}"]`)) return;
  const hint = body.querySelector('p.muted');
  if (hint) hint.remove();
  body.insertAdjacentHTML('beforeend', messageHtml(m));
  body.scrollTop = body.scrollHeight;
}

async function refreshList() {
  try {
    const { items } = await get('/conversations');
    conversations = items;
    renderList();
  } catch (err) {
    // giữ danh sách cũ
  }
}

(async () => {
  const { user, main } = await initDashboard({ active: 'messages', title: 'Tin nhắn', subtitle: 'Trao đổi với người mua và người bán.' });
  me = user;
  main.innerHTML = '<div class="chat"><div class="chat-list" id="chat-list"></div><div class="chat-main" id="chat-main"><div class="empty">Chọn một cuộc trò chuyện ở bên trái.</div></div></div>';
  await refreshList();
  qs('#chat-list').addEventListener('click', (e) => {
    const item = e.target.closest('.chat-item');
    if (item) openConversation(Number(item.dataset.id));
  });
  const fromUrl = Number(new URLSearchParams(window.location.search).get('c'));
  if (fromUrl) openConversation(fromUrl);

  connectRealtime();
  onRealtime('message:new', (m) => {
    if (m.conversationId === activeId) {
      appendMessage(m);
      if (m.senderId !== me.id) post(`/conversations/${activeId}/read`).catch(() => {});
    }
    refreshList();
  });
  onRealtime('typing', (t) => {
    if (t.conversationId !== activeId) return;
    const el = qs('#typing');
    if (!el) return;
    el.textContent = `${t.name} đang nhập...`;
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => { el.textContent = ''; }, 2500);
  });
  // Dự phòng khi không có kết nối thời gian thực
  setInterval(async () => {
    if (!activeId || document.hidden) return;
    try {
      const data = await get(`/conversations/${activeId}/messages`, { limit: 20 });
      data.messages.forEach(appendMessage);
    } catch (err) {
      // bỏ qua
    }
  }, 15000);
})();
