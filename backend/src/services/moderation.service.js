'use strict';
/** Kiểm duyệt tin đăng: duyệt, từ chối, ẩn, hiện lại — có ghi ModerationLogs và AuditLogs */
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const { normalizeSearch, escapeLike } = require('../utils/text');
const carStatus = require('../utils/carStatus');
const { CARD_SELECT, CARD_FROM, mapCard } = require('./car.service');
const notificationService = require('./notification.service');
const audit = require('./audit.service');

async function queue({ status, q, page, pageSize }) {
  const params = { offset: (page - 1) * pageSize, pageSize };
  const where = ['1 = 1'];
  if (status) {
    params.status = status;
    where.push('c.Status = @status');
  } else {
    where.push("c.Status <> 'DRAFT'");
  }
  const keyword = normalizeSearch(q || '');
  if (keyword) {
    params.kw = `%${escapeLike(keyword)}%`;
    params.kwRaw = `%${escapeLike(q.trim())}%`;
    where.push('(c.SearchText LIKE @kw OR u.Email LIKE @kwRaw OR u.FullName LIKE @kwRaw)');
  }
  const result = await db.query(
    `SELECT ${CARD_SELECT}, c.SubmittedAt AS submittedAt, c.RejectReason AS rejectReason, c.HiddenByModerator AS hiddenByModerator,
            u.Email AS sellerEmail, (SELECT COUNT(*) FROM dbo.Reports r WHERE r.CarId = c.CarId AND r.Status IN ('PENDING', 'PROCESSING')) AS openReports,
            COUNT(*) OVER() AS totalCount
     ${CARD_FROM}
     WHERE ${where.join(' AND ')}
     ORDER BY CASE WHEN c.Status = 'PENDING' THEN 0 ELSE 1 END, COALESCE(c.SubmittedAt, c.CreatedAt) ASC, c.CarId
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
     SELECT Status AS status, COUNT(*) AS total FROM dbo.Cars GROUP BY Status;`,
    params
  );
  const rows = result.recordsets[0];
  const out = pageResult(rows.map((r) => ({ ...mapCard(r), hiddenByModerator: Boolean(r.hiddenByModerator) })), rows.length ? rows[0].totalCount : 0, { page, pageSize });
  out.statusCounts = Object.fromEntries(result.recordsets[1].map((r) => [r.status, r.total]));
  return out;
}

async function history(carId) {
  const result = await db.query(
    `SELECT ml.ModerationLogId AS id, ml.Action AS action, ml.FromStatus AS fromStatus, ml.ToStatus AS toStatus,
            ml.Reason AS reason, ml.CreatedAt AS createdAt, u.FullName AS moderatorName
     FROM dbo.ModerationLogs ml JOIN dbo.Users u ON u.UserId = ml.ModeratorId
     WHERE ml.CarId = @carId ORDER BY ml.CreatedAt DESC`,
    { carId }
  );
  return result.recordset.map((r) => ({ ...r, id: Number(r.id) }));
}

const MESSAGES = {
  APPROVE: { title: 'Tin đăng đã được duyệt', type: 'CAR_APPROVED' },
  REJECT: { title: 'Tin đăng bị từ chối', type: 'CAR_REJECTED' },
  HIDE: { title: 'Tin đăng bị ẩn do vi phạm', type: 'CAR_HIDDEN' },
  UNHIDE: { title: 'Tin đăng được hiển thị lại', type: 'CAR_UNHIDDEN' },
};

async function moderate(carId, moderator, action, reason, client) {
  if ((action === 'REJECT' || action === 'HIDE') && !reason) throw ApiError.badRequest('Vui lòng nhập lý do');
  const outcome = await db.withTransaction(async (tx) => {
    const r = await tx.query(
      `SELECT CarId AS id, SellerId AS sellerId, Status AS status, Title AS title, HiddenByModerator AS hiddenByModerator
       FROM dbo.Cars WITH (UPDLOCK, ROWLOCK) WHERE CarId = @carId`,
      { carId }
    );
    const car = r.recordset[0];
    if (!car) throw ApiError.notFound('Không tìm thấy tin đăng');
    const to = carStatus.moderationTarget(action, car.status);
    if (!to) throw ApiError.conflict(`Không thể thực hiện thao tác này với tin đang ở trạng thái "${carStatus.STATUS_LABELS[car.status]}"`);
    if (action === 'UNHIDE' && !car.hiddenByModerator) throw ApiError.conflict('Tin do showroom tự ẩn, quản trị viên không hiện lại thay showroom');
    await tx.query(
      `UPDATE dbo.Cars SET
         Status = @to,
         RejectReason = CASE WHEN @action = 'REJECT' THEN @reason ELSE NULL END,
         HiddenByModerator = CASE WHEN @action = 'HIDE' THEN 1 ELSE 0 END,
         ApprovedAt = CASE WHEN @action = 'APPROVE' THEN SYSUTCDATETIME() ELSE ApprovedAt END,
         UpdatedAt = SYSUTCDATETIME()
       WHERE CarId = @carId`,
      { to, action, reason: reason || null, carId }
    );
    await tx.query(
      `INSERT INTO dbo.ModerationLogs (CarId, ModeratorId, Action, FromStatus, ToStatus, Reason)
       VALUES (@carId, @moderatorId, @action, @from, @to, @reason)`,
      { carId, moderatorId: moderator.id, action, from: car.status, to, reason: reason || null }
    );
    return { car, to };
  });
  const msg = MESSAGES[action];
  await notificationService.notify(outcome.car.sellerId, {
    type: msg.type,
    title: msg.title,
    content: `${outcome.car.title}${reason ? `. Lý do: ${reason}` : ''}`,
    linkUrl: action === 'APPROVE' || action === 'UNHIDE' ? `/car-detail.html?id=${carId}` : '/seller/cars.html',
  });
  await audit.log({ userId: moderator.id, action: `CAR_${action}`, entityType: 'Car', entityId: carId, details: { from: outcome.car.status, to: outcome.to, reason: reason || undefined }, ip: client.ip, userAgent: client.userAgent });
  return { id: carId, status: outcome.to };
}

module.exports = { queue, history, moderate };
