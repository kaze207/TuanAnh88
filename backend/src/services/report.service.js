'use strict';
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const { REPORT_REASONS } = require('../config/constants');
const notificationService = require('./notification.service');
const audit = require('./audit.service');

async function create(user, data, client) {
  if (data.targetType === 'CAR') {
    const car = await db.query('SELECT SellerId AS sellerId, Status AS status FROM dbo.Cars WHERE CarId = @carId', { carId: data.carId });
    const row = car.recordset[0];
    if (!row || !['APPROVED', 'SOLD', 'HIDDEN'].includes(row.status)) throw ApiError.notFound('Không tìm thấy tin đăng');
    if (row.sellerId === user.id) throw ApiError.badRequest('Bạn không thể báo cáo tin đăng của chính mình');
  } else {
    if (data.reportedUserId === user.id) throw ApiError.badRequest('Bạn không thể báo cáo chính mình');
    const u = await db.query('SELECT COUNT(*) AS ok FROM dbo.Users WHERE UserId = @id', { id: data.reportedUserId });
    if (!u.recordset[0].ok) throw ApiError.notFound('Không tìm thấy tài khoản');
  }
  const dup = await db.query(
    `SELECT COUNT(*) AS total FROM dbo.Reports
     WHERE ReporterId = @reporterId AND Status IN ('PENDING', 'PROCESSING')
       AND ((@carId IS NOT NULL AND CarId = @carId) OR (@userId IS NOT NULL AND ReportedUserId = @userId))`,
    { reporterId: user.id, carId: data.carId || null, userId: data.reportedUserId || null }
  );
  if (dup.recordset[0].total > 0) throw ApiError.conflict('Bạn đã gửi báo cáo cho đối tượng này và đang chờ xử lý');
  const inserted = await db.query(
    `INSERT INTO dbo.Reports (ReporterId, TargetType, CarId, ReportedUserId, Reason, Description)
     OUTPUT INSERTED.ReportId AS id
     VALUES (@reporterId, @targetType, @carId, @reportedUserId, @reason, @description)`,
    {
      reporterId: user.id, targetType: data.targetType, carId: data.carId || null,
      reportedUserId: data.reportedUserId || null, reason: data.reason, description: data.description || null,
    }
  );
  await audit.log({ userId: user.id, action: 'REPORT_CREATE', entityType: 'Report', entityId: inserted.recordset[0].id, ip: client.ip, userAgent: client.userAgent });
  return { id: inserted.recordset[0].id, status: 'PENDING' };
}

const SELECT_REPORT = `
  r.ReportId AS id, r.TargetType AS targetType, r.CarId AS carId, r.ReportedUserId AS reportedUserId, r.Reason AS reason,
  r.Description AS description, r.Status AS status, r.ResolutionNote AS resolutionNote, r.CreatedAt AS createdAt,
  r.UpdatedAt AS updatedAt, r.ResolvedAt AS resolvedAt,
  reporter.UserId AS reporterId, reporter.FullName AS reporterName,
  c.Title AS carTitle, c.Status AS carStatus, c.SellerId AS carSellerId,
  ru.FullName AS reportedUserName, ru.Status AS reportedUserStatus,
  h.FullName AS handledByName`;

const FROM_REPORT = `
  FROM dbo.Reports r
  JOIN dbo.Users reporter ON reporter.UserId = r.ReporterId
  LEFT JOIN dbo.Cars c ON c.CarId = r.CarId
  LEFT JOIN dbo.Users ru ON ru.UserId = r.ReportedUserId
  LEFT JOIN dbo.Users h ON h.UserId = r.HandledBy`;

function mapReport(row) {
  const { totalCount, ...rest } = row;
  return { ...rest, reasonLabel: REPORT_REASONS[row.reason] || row.reason };
}

async function listMine(userId, { page, pageSize }) {
  const result = await db.query(
    `SELECT ${SELECT_REPORT}, COUNT(*) OVER() AS totalCount ${FROM_REPORT}
     WHERE r.ReporterId = @userId ORDER BY r.CreatedAt DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    { userId, offset: (page - 1) * pageSize, pageSize }
  );
  const rows = result.recordset;
  return pageResult(rows.map(mapReport), rows.length ? rows[0].totalCount : 0, { page, pageSize });
}

async function adminList({ status, targetType, page, pageSize }) {
  const params = { offset: (page - 1) * pageSize, pageSize };
  const where = ['1 = 1'];
  if (status) { params.status = status; where.push('r.Status = @status'); }
  if (targetType) { params.targetType = targetType; where.push('r.TargetType = @targetType'); }
  const result = await db.query(
    `SELECT ${SELECT_REPORT}, COUNT(*) OVER() AS totalCount ${FROM_REPORT}
     WHERE ${where.join(' AND ')}
     ORDER BY CASE r.Status WHEN 'PENDING' THEN 0 WHEN 'PROCESSING' THEN 1 ELSE 2 END, r.CreatedAt DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
     SELECT Status AS status, COUNT(*) AS total FROM dbo.Reports GROUP BY Status;`,
    params
  );
  const rows = result.recordsets[0];
  const out = pageResult(rows.map(mapReport), rows.length ? rows[0].totalCount : 0, { page, pageSize });
  out.statusCounts = Object.fromEntries(result.recordsets[1].map((r) => [r.status, r.total]));
  return out;
}

/**
 * Xử lý báo cáo: PENDING -> PROCESSING -> RESOLVED / REJECTED.
 * Có thể kèm biện pháp: ẩn tin (cần quyền car.moderate) hoặc khóa tài khoản (cần quyền user.manage).
 */
async function processReport(reportId, admin, { status, note, action }, client) {
  const result = await db.query(`SELECT ${SELECT_REPORT} ${FROM_REPORT} WHERE r.ReportId = @id`, { id: reportId });
  const report = result.recordset[0];
  if (!report) throw ApiError.notFound('Không tìm thấy báo cáo');
  const allowed = {
    PENDING: ['PROCESSING', 'RESOLVED', 'REJECTED'],
    PROCESSING: ['RESOLVED', 'REJECTED'],
  }[report.status] || [];
  if (!allowed.includes(status)) throw ApiError.conflict('Báo cáo đã được xử lý xong, không thể đổi trạng thái');
  if (action !== 'NONE' && status !== 'RESOLVED') throw ApiError.badRequest('Chỉ áp dụng biện pháp khi đánh dấu báo cáo đã xử lý');

  if (action === 'HIDE_CAR') {
    if (!admin.permissions.has('car.moderate')) throw ApiError.forbidden('Bạn không có quyền ẩn tin đăng');
    if (report.targetType !== 'CAR') throw ApiError.badRequest('Báo cáo này không nhắm vào tin đăng');
    if (report.carStatus === 'APPROVED') {
      const moderation = require('./moderation.service');
      await moderation.moderate(report.carId, admin, 'HIDE', note || `Vi phạm theo báo cáo số ${reportId}`, client);
    }
  }
  if (action === 'LOCK_USER') {
    if (!admin.permissions.has('user.manage')) throw ApiError.forbidden('Bạn không có quyền khóa tài khoản');
    const targetUserId = report.targetType === 'USER' ? report.reportedUserId : report.carSellerId;
    const userAdmin = require('./user-admin.service');
    await userAdmin.setLock(targetUserId, admin, true, note || `Vi phạm theo báo cáo số ${reportId}`, client);
  }

  await db.query(
    `UPDATE dbo.Reports SET Status = @status, ResolutionNote = @note, HandledBy = @adminId, UpdatedAt = SYSUTCDATETIME(),
       ResolvedAt = CASE WHEN @status IN ('RESOLVED', 'REJECTED') THEN SYSUTCDATETIME() ELSE NULL END
     WHERE ReportId = @id`,
    { status, note: note || null, adminId: admin.id, id: reportId }
  );
  const labels = { PROCESSING: 'đang được xử lý', RESOLVED: 'đã được xử lý', REJECTED: 'không được chấp nhận' };
  await notificationService.notify(report.reporterId, {
    type: 'REPORT_UPDATED', title: 'Cập nhật báo cáo vi phạm',
    content: `Báo cáo số ${reportId} ${labels[status]}${note ? `: ${note}` : ''}.`, linkUrl: '/account/reports.html',
  });
  await audit.log({ userId: admin.id, action: 'REPORT_PROCESS', entityType: 'Report', entityId: reportId, details: { from: report.status, to: status, action }, ip: client.ip, userAgent: client.userAgent });
  return { id: reportId, status };
}

module.exports = { create, listMine, adminList, processReport };
