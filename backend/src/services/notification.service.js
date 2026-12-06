'use strict';
const db = require('../config/database');
const realtime = require('../sockets/realtime');
const { pageResult } = require('../utils/http');

/** Tạo thông báo cho một người dùng và đẩy ngay qua Socket.IO nếu họ đang trực tuyến */
async function notify(userId, { type, title, content = null, linkUrl = null }, runner = db) {
  if (!userId) return null;
  const safeLink = typeof linkUrl === 'string' && linkUrl.startsWith('/') && !linkUrl.startsWith('//') ? linkUrl : null;
  try {
    const result = await runner.query(
      `INSERT INTO dbo.Notifications (UserId, Type, Title, Content, LinkUrl)
       OUTPUT INSERTED.NotificationId AS id, INSERTED.CreatedAt AS createdAt
       VALUES (@userId, @type, @title, @content, @linkUrl)`,
      {
        userId,
        type: String(type).slice(0, 40),
        title: String(title).slice(0, 200),
        content: content ? String(content).slice(0, 500) : null,
        linkUrl: safeLink ? safeLink.slice(0, 300) : null,
      }
    );
    const row = result.recordset[0];
    const payload = { id: Number(row.id), type, title, content, linkUrl: safeLink, isRead: false, createdAt: row.createdAt };
    if (runner === db) realtime.emitToUser(userId, 'notification:new', payload);
    return payload;
  } catch (err) {
    if (runner !== db) throw err;
    console.error('[notification] Không tạo được thông báo:', err.message);
    return null;
  }
}

async function list(userId, paging, { unreadOnly = false } = {}) {
  const result = await db.query(
    `SELECT NotificationId AS id, Type AS type, Title AS title, Content AS content, LinkUrl AS linkUrl,
            IsRead AS isRead, CreatedAt AS createdAt, COUNT(*) OVER() AS totalCount
     FROM dbo.Notifications
     WHERE UserId = @userId AND (@unreadOnly = 0 OR IsRead = 0)
     ORDER BY CreatedAt DESC, NotificationId DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    { userId, unreadOnly: unreadOnly ? 1 : 0, offset: paging.offset, pageSize: paging.pageSize }
  );
  const rows = result.recordset;
  const total = rows.length ? rows[0].totalCount : 0;
  return pageResult(rows.map(({ totalCount, ...r }) => ({ ...r, id: Number(r.id) })), total, paging);
}

async function unreadCount(userId) {
  const result = await db.query(
    'SELECT COUNT(*) AS total FROM dbo.Notifications WHERE UserId = @userId AND IsRead = 0',
    { userId }
  );
  return result.recordset[0].total;
}

async function markRead(userId, notificationId) {
  await db.query(
    'UPDATE dbo.Notifications SET IsRead = 1 WHERE NotificationId = @id AND UserId = @userId',
    { id: notificationId, userId }
  );
}

async function markAllRead(userId) {
  await db.query('UPDATE dbo.Notifications SET IsRead = 1 WHERE UserId = @userId AND IsRead = 0', { userId });
}

module.exports = { notify, list, unreadCount, markRead, markAllRead };
