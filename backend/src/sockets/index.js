'use strict';
/**
 * Socket.IO: tin nhắn và thông báo thời gian thực.
 * Xác thực bằng chính cookie đăng nhập (httpOnly) gửi kèm khi bắt tay kết nối.
 */
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { config } = require('../config/env');
const authService = require('../services/auth.service');
const conversationService = require('../services/conversation.service');
const realtime = require('./realtime');

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    try {
      out[key] = decodeURIComponent(value);
    } catch (err) {
      out[key] = value;
    }
  }
  return out;
}

function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: config.corsOrigins.length ? { origin: config.corsOrigins, credentials: true } : undefined,
    maxHttpBufferSize: 64 * 1024,
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = cookies[config.auth.cookieName];
      if (!token) return next(new Error('UNAUTHORIZED'));
      const payload = jwt.verify(token, config.auth.jwtSecret, { issuer: 'car-market' });
      const user = await authService.getAuthContext(Number(payload.sub));
      if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== payload.tv) return next(new Error('UNAUTHORIZED'));
      socket.data.user = user;
      return next();
    } catch (err) {
      return next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket.data;
    socket.join(`user:${user.id}`);

    // Báo cho người còn lại trong hội thoại biết mình đang gõ
    socket.on('typing', async (payload) => {
      const conversationId = Number(payload && payload.conversationId);
      if (!Number.isInteger(conversationId) || conversationId <= 0) return;
      try {
        const conv = await conversationService.getParticipants(conversationId);
        conversationService.assertParticipant(conv, user);
        const other = conv.buyerId === user.id ? conv.sellerId : conv.buyerId;
        realtime.emitToUser(other, 'typing', { conversationId, userId: user.id, name: user.fullName });
      } catch (err) {
        // bỏ qua yêu cầu không hợp lệ
      }
    });
  });

  realtime.setIo(io);
  return io;
}

module.exports = { initSockets };
