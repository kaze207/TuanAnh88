'use strict';
/**
 * Điểm trung gian để các service gửi sự kiện thời gian thực mà không phụ thuộc trực tiếp Socket.IO.
 * Khi chạy kiểm thử hoặc chưa khởi động Socket.IO thì các hàm emit không làm gì.
 */
let io = null;

function setIo(instance) {
  io = instance;
}

function emitToUser(userId, event, payload) {
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit(event, payload);
}

function emitToConversation(conversationId, event, payload) {
  if (!io || !conversationId) return;
  io.to(`conversation:${conversationId}`).emit(event, payload);
}

module.exports = { setIo, emitToUser, emitToConversation };
