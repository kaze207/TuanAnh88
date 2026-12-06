'use strict';
const db = require('../config/database');

/**
 * Ghi nhật ký thao tác (AuditLogs). Không bao giờ làm hỏng thao tác chính nếu ghi nhật ký lỗi.
 * runner: truyền vào khi muốn ghi trong cùng giao dịch.
 */
async function log({ userId = null, action, entityType = null, entityId = null, details = null, ip = null, userAgent = null }, runner = db) {
  try {
    await runner.query(
      `INSERT INTO dbo.AuditLogs (UserId, Action, EntityType, EntityId, Details, IpAddress, UserAgent)
       VALUES (@userId, @action, @entityType, @entityId, @details, @ip, @userAgent)`,
      {
        userId,
        action: String(action).slice(0, 60),
        entityType: entityType ? String(entityType).slice(0, 40) : null,
        entityId: entityId !== null && entityId !== undefined ? String(entityId).slice(0, 40) : null,
        details: details ? JSON.stringify(details) : null,
        ip: ip ? String(ip).slice(0, 45) : null,
        userAgent: userAgent ? String(userAgent).slice(0, 300) : null,
      }
    );
  } catch (err) {
    if (runner !== db) throw err;
    console.error('[audit] Không ghi được nhật ký:', err.message);
  }
}

module.exports = { log };
