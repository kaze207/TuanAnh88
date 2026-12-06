'use strict';
/** Tra cứu nhật ký quản trị, nhật ký kiểm duyệt và danh sách giao dịch cho khu vực quản trị */
const db = require('../config/database');
const { pageResult } = require('../utils/http');
const { escapeLike } = require('../utils/text');

function dateFilters(query, params, column, where) {
  if (query.from) { params.from = new Date(query.from); where.push(`${column} >= @from`); }
  if (query.to) { params.to = new Date(query.to); where.push(`${column} < DATEADD(DAY, 1, @to)`); }
}

async function auditLogs(query) {
  const { page, pageSize } = query;
  const params = { offset: (page - 1) * pageSize, pageSize };
  const where = ['1 = 1'];
  if (query.action) { params.action = query.action; where.push('a.Action = @action'); }
  if (query.userId) { params.userId = query.userId; where.push('a.UserId = @userId'); }
  dateFilters(query, params, 'a.CreatedAt', where);
  const result = await db.query(
    `SELECT a.AuditLogId AS id, a.Action AS action, a.EntityType AS entityType, a.EntityId AS entityId, a.Details AS details,
            a.IpAddress AS ipAddress, a.UserAgent AS userAgent, a.CreatedAt AS createdAt, a.UserId AS userId, u.FullName AS userName, u.Email AS userEmail,
            COUNT(*) OVER() AS totalCount
     FROM dbo.AuditLogs a LEFT JOIN dbo.Users u ON u.UserId = a.UserId
     WHERE ${where.join(' AND ')}
     ORDER BY a.CreatedAt DESC, a.AuditLogId DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
     SELECT DISTINCT Action AS action FROM dbo.AuditLogs ORDER BY Action;`,
    params
  );
  const rows = result.recordsets[0];
  const out = pageResult(rows.map(({ totalCount, details, ...r }) => {
    let parsed;
    try { parsed = details ? JSON.parse(details) : null; } catch (err) { parsed = null; }
    return { ...r, id: Number(r.id), details: parsed };
  }), rows.length ? rows[0].totalCount : 0, { page, pageSize });
  out.actions = result.recordsets[1].map((r) => r.action);
  return out;
}

async function moderationLogs(query) {
  const { page, pageSize } = query;
  const params = { offset: (page - 1) * pageSize, pageSize };
  const where = ['1 = 1'];
  if (query.action) { params.action = query.action; where.push('ml.Action = @action'); }
  if (query.userId) { params.userId = query.userId; where.push('ml.ModeratorId = @userId'); }
  dateFilters(query, params, 'ml.CreatedAt', where);
  const result = await db.query(
    `SELECT ml.ModerationLogId AS id, ml.CarId AS carId, c.Title AS carTitle, ml.Action AS action, ml.FromStatus AS fromStatus,
            ml.ToStatus AS toStatus, ml.Reason AS reason, ml.CreatedAt AS createdAt, u.FullName AS moderatorName,
            COUNT(*) OVER() AS totalCount
     FROM dbo.ModerationLogs ml JOIN dbo.Cars c ON c.CarId = ml.CarId JOIN dbo.Users u ON u.UserId = ml.ModeratorId
     WHERE ${where.join(' AND ')}
     ORDER BY ml.CreatedAt DESC, ml.ModerationLogId DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    params
  );
  const rows = result.recordset;
  return pageResult(rows.map(({ totalCount, ...r }) => ({ ...r, id: Number(r.id) })), rows.length ? rows[0].totalCount : 0, { page, pageSize });
}

async function transactions(query) {
  const { page, pageSize } = query;
  const params = { offset: (page - 1) * pageSize, pageSize };
  const where = ['1 = 1'];
  if (query.status) { params.status = query.status; where.push('t.Status = @status'); }
  if (query.q && query.q.trim()) {
    params.kw = `%${escapeLike(query.q.trim())}%`;
    where.push('(c.Title LIKE @kw OR buyer.FullName LIKE @kw OR seller.FullName LIKE @kw)');
  }
  const result = await db.query(
    `SELECT t.TransactionId AS id, t.Status AS status, t.AgreedPrice AS agreedPrice, t.Note AS note, t.CreatedAt AS createdAt,
            t.CompletedAt AS completedAt, t.CancelledAt AS cancelledAt, c.CarId AS carId, c.Title AS carTitle,
            buyer.FullName AS buyerName, seller.FullName AS sellerName, r.Rating AS reviewRating,
            COUNT(*) OVER() AS totalCount
     FROM dbo.Transactions t
     JOIN dbo.Cars c ON c.CarId = t.CarId
     JOIN dbo.Users buyer ON buyer.UserId = t.BuyerId
     JOIN dbo.Users seller ON seller.UserId = c.SellerId
     LEFT JOIN dbo.Reviews r ON r.TransactionId = t.TransactionId
     WHERE ${where.join(' AND ')}
     ORDER BY t.CreatedAt DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
     SELECT Status AS status, COUNT(*) AS total, ISNULL(SUM(AgreedPrice), 0) AS value FROM dbo.Transactions GROUP BY Status;`,
    params
  );
  const rows = result.recordsets[0];
  const out = pageResult(rows.map(({ totalCount, ...r }) => ({ ...r, agreedPrice: Number(r.agreedPrice) })), rows.length ? rows[0].totalCount : 0, { page, pageSize });
  out.summary = Object.fromEntries(result.recordsets[1].map((r) => [r.status, { total: r.total, value: Number(r.value) }]));
  return out;
}

module.exports = { auditLogs, moderationLogs, transactions };
