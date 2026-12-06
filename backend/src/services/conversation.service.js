'use strict';
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const realtime = require('../sockets/realtime');
const notificationService = require('./notification.service');

/** Mở (hoặc lấy lại) hội thoại giữa người mua và người bán về một xe */
async function start(user, { carId, content }) {
  const carResult = await db.query(
    `SELECT c.CarId AS id, c.SellerId AS sellerId, c.Status AS status, c.Title AS title, u.Status AS sellerStatus
     FROM dbo.Cars c JOIN dbo.Users u ON u.UserId = c.SellerId WHERE c.CarId = @carId`,
    { carId }
  );
  const car = carResult.recordset[0];
  if (!car || !['APPROVED', 'SOLD'].includes(car.status) || car.sellerStatus !== 'ACTIVE') {
    throw ApiError.notFound('Tin đăng không tồn tại hoặc không nhận tin nhắn');
  }
  if (car.sellerId === user.id) throw ApiError.badRequest('Đây là tin đăng của bạn');
  let conversationId;
  const existing = await db.query('SELECT ConversationId AS id FROM dbo.Conversations WHERE CarId = @carId AND BuyerId = @buyerId', { carId, buyerId: user.id });
  if (existing.recordset[0]) {
    conversationId = existing.recordset[0].id;
  } else {
    try {
      const inserted = await db.query(
        `INSERT INTO dbo.Conversations (CarId, BuyerId, SellerId) OUTPUT INSERTED.ConversationId AS id
         VALUES (@carId, @buyerId, @sellerId)`,
        { carId, buyerId: user.id, sellerId: car.sellerId }
      );
      conversationId = inserted.recordset[0].id;
    } catch (err) {
      // hai yêu cầu cùng lúc: bản ghi đã được tạo bởi yêu cầu kia
      const again = await db.query('SELECT ConversationId AS id FROM dbo.Conversations WHERE CarId = @carId AND BuyerId = @buyerId', { carId, buyerId: user.id });
      if (!again.recordset[0]) throw err;
      conversationId = again.recordset[0].id;
    }
  }
  if (content && content.trim()) await send(user, conversationId, content.trim());
  return { id: conversationId };
}

async function getParticipants(conversationId) {
  const result = await db.query(
    `SELECT cv.ConversationId AS id, cv.BuyerId AS buyerId, cv.SellerId AS sellerId, cv.CarId AS carId,
            c.Title AS carTitle, c.Price AS carPrice, c.Status AS carStatus,
            (SELECT TOP (1) ImageUrl FROM dbo.CarImages ci WHERE ci.CarId = c.CarId ORDER BY ci.IsPrimary DESC, ci.SortOrder) AS carThumbnailUrl,
            b.FullName AS buyerName, b.AvatarUrl AS buyerAvatarUrl, s.FullName AS sellerName, s.AvatarUrl AS sellerAvatarUrl
     FROM dbo.Conversations cv
     LEFT JOIN dbo.Cars c ON c.CarId = cv.CarId
     JOIN dbo.Users b ON b.UserId = cv.BuyerId
     JOIN dbo.Users s ON s.UserId = cv.SellerId
     WHERE cv.ConversationId = @id`,
    { id: conversationId }
  );
  const row = result.recordset[0];
  if (!row) throw ApiError.notFound('Không tìm thấy hội thoại');
  return { ...row, carPrice: row.carPrice === null ? null : Number(row.carPrice) };
}

function assertParticipant(conv, user) {
  if (conv.buyerId !== user.id && conv.sellerId !== user.id) {
    throw ApiError.forbidden('Bạn không thuộc hội thoại này');
  }
}

async function list(user) {
  const result = await db.query(
    `SELECT cv.ConversationId AS id, cv.CarId AS carId, c.Title AS carTitle,
            (SELECT TOP (1) ImageUrl FROM dbo.CarImages ci WHERE ci.CarId = c.CarId ORDER BY ci.IsPrimary DESC, ci.SortOrder) AS carThumbnailUrl,
            CASE WHEN cv.BuyerId = @userId THEN cv.SellerId ELSE cv.BuyerId END AS otherUserId,
            CASE WHEN cv.BuyerId = @userId THEN s.FullName ELSE b.FullName END AS otherName,
            CASE WHEN cv.BuyerId = @userId THEN s.AvatarUrl ELSE b.AvatarUrl END AS otherAvatarUrl,
            CASE WHEN cv.BuyerId = @userId THEN 'buyer' ELSE 'seller' END AS myRole,
            lm.Content AS lastMessage, lm.CreatedAt AS lastMessageAt, lm.SenderId AS lastSenderId,
            (SELECT COUNT(*) FROM dbo.Messages m WHERE m.ConversationId = cv.ConversationId AND m.SenderId <> @userId AND m.IsRead = 0) AS unreadCount
     FROM dbo.Conversations cv
     JOIN dbo.Users b ON b.UserId = cv.BuyerId
     JOIN dbo.Users s ON s.UserId = cv.SellerId
     LEFT JOIN dbo.Cars c ON c.CarId = cv.CarId
     OUTER APPLY (SELECT TOP (1) m.Content, m.CreatedAt, m.SenderId FROM dbo.Messages m
                  WHERE m.ConversationId = cv.ConversationId ORDER BY m.MessageId DESC) lm
     WHERE cv.BuyerId = @userId OR cv.SellerId = @userId
     ORDER BY COALESCE(lm.CreatedAt, cv.CreatedAt) DESC`,
    { userId: user.id }
  );
  return result.recordset;
}

async function messages(user, conversationId, { before, limit }) {
  const conv = await getParticipants(conversationId);
  assertParticipant(conv, user);
  const result = await db.query(
    `SELECT TOP (@limit) m.MessageId AS id, m.SenderId AS senderId, m.Content AS content, m.IsRead AS isRead, m.CreatedAt AS createdAt
     FROM dbo.Messages m
     WHERE m.ConversationId = @conversationId AND (@before = 0 OR m.MessageId < @before)
     ORDER BY m.MessageId DESC`,
    { conversationId, before: before || 0, limit }
  );
  await markRead(user, conversationId, conv);
  return {
    conversation: conv,
    messages: result.recordset.map((m) => ({ ...m, id: Number(m.id) })).reverse(),
    hasMore: result.recordset.length === limit,
  };
}

async function markRead(user, conversationId, conv = null) {
  const c = conv || await getParticipants(conversationId);
  assertParticipant(c, user);
  const result = await db.query(
    'UPDATE dbo.Messages SET IsRead = 1 WHERE ConversationId = @conversationId AND SenderId <> @userId AND IsRead = 0',
    { conversationId, userId: user.id }
  );
  if (result.rowsAffected[0] > 0) {
    const other = c.buyerId === user.id ? c.sellerId : c.buyerId;
    realtime.emitToUser(other, 'message:read', { conversationId, readerId: user.id });
  }
}

async function send(user, conversationId, content) {
  const conv = await getParticipants(conversationId);
  assertParticipant(conv, user);
  const recipientId = conv.buyerId === user.id ? conv.sellerId : conv.buyerId;
  const recipient = await db.query('SELECT Status AS status FROM dbo.Users WHERE UserId = @id', { id: recipientId });
  if (!recipient.recordset[0] || recipient.recordset[0].status !== 'ACTIVE') {
    throw ApiError.conflict('Người nhận hiện không thể nhận tin nhắn');
  }
  const inserted = await db.query(
    `INSERT INTO dbo.Messages (ConversationId, SenderId, Content)
     OUTPUT INSERTED.MessageId AS id, INSERTED.CreatedAt AS createdAt
     VALUES (@conversationId, @senderId, @content)`,
    { conversationId, senderId: user.id, content }
  );
  const row = inserted.recordset[0];
  const message = { id: Number(row.id), conversationId, senderId: user.id, senderName: user.fullName, content, isRead: false, createdAt: row.createdAt };
  realtime.emitToUser(recipientId, 'message:new', message);
  realtime.emitToUser(user.id, 'message:new', message);
  // Chỉ tạo thông báo nếu đây là tin chưa đọc đầu tiên, tránh làm phiền khi nhắn liên tục
  const unread = await db.query(
    'SELECT COUNT(*) AS total FROM dbo.Messages WHERE ConversationId = @conversationId AND SenderId = @senderId AND IsRead = 0',
    { conversationId, senderId: user.id }
  );
  if (unread.recordset[0].total === 1) {
    await notificationService.notify(recipientId, {
      type: 'MESSAGE_NEW', title: 'Tin nhắn mới',
      content: `${user.fullName}: ${content.slice(0, 120)}`,
      linkUrl: `/account/messages.html?c=${conversationId}`,
    });
  }
  return message;
}

async function unreadTotal(userId) {
  const result = await db.query(
    `SELECT COUNT(*) AS total FROM dbo.Messages m
     JOIN dbo.Conversations cv ON cv.ConversationId = m.ConversationId
     WHERE (cv.BuyerId = @userId OR cv.SellerId = @userId) AND m.SenderId <> @userId AND m.IsRead = 0`,
    { userId }
  );
  return result.recordset[0].total;
}

module.exports = { start, list, messages, send, markRead, unreadTotal, getParticipants, assertParticipant };
