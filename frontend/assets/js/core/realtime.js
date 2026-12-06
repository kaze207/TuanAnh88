// Kết nối Socket.IO để nhận tin nhắn và thông báo ngay lập tức (tự rơi về hỏi định kỳ nếu không kết nối được)
import { API_BASE } from './config.js';

let socketPromise = null;
const handlers = {};

function loadClientScript() {
  if (window.io) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${API_BASE}/socket.io/socket.io.js`;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

export function connectRealtime() {
  if (!socketPromise) {
    socketPromise = loadClientScript()
      .then(() => {
        const socket = window.io(API_BASE || undefined, { withCredentials: true, transports: ['websocket', 'polling'] });
        Object.entries(handlers).forEach(([event, list]) => list.forEach((fn) => socket.on(event, fn)));
        return socket;
      })
      .catch(() => null);
  }
  return socketPromise;
}

export function onRealtime(event, fn) {
  if (socketPromise) {
    socketPromise.then((s) => s && s.on(event, fn));
  } else {
    (handlers[event] = handlers[event] || []).push(fn);
  }
}

export async function emitRealtime(event, payload) {
  const s = await connectRealtime();
  if (s) s.emit(event, payload);
}
