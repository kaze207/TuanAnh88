'use strict';
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const notificationService = require('./notification.service');
const audit = require('./audit.service');

const fmtMoney = (n) => `${Number(n).toLocaleString('vi-VN')} đồng`;

async function addHistory(tx, transactionId, from, to, userId, note) {
  await tx.query(
    `INSERT INTO dbo.TransactionStatusHistory (TransactionId, FromStatus, ToStatus, ChangedBy, Note)
     VALUES (@transactionId, @from, @to, @userId, @note)`,
    { transactionId, from, to, userId, note: note || null }
  );
}

/** Người bán tạo giao dịch cho một người mua đã đặt lịch hoặc nhắn tin về xe */
async function create(user, { carId, buyerId, agreedPrice, appointmentId, note }, client) {
  const created = await db.withTransaction(async (tx) => {
    const carResult = await tx.query(
      'SELECT CarId AS id, SellerId AS sellerId, Status AS status, Title AS title, HiddenByModerator AS hiddenByModerator FROM dbo.Cars WITH (UPDLOCK, ROWLOCK) WHERE CarId = @carId',
      { carId }
    );
    const car = carResult.recordset[0];
    if (!car) throw ApiError.notFound('Không tìm thấy xe');
    if (car.sellerId !== user.id) throw ApiError.forbidden('Bạn chỉ tạo được giao dịch cho xe của mình');
    if (!(car.status === 'APPROVED' || (car.status === 'HIDDEN' && !car.hiddenByModerator))) {
      throw ApiError.conflict('Xe không ở trạng thái có thể giao dịch');
    }
    if (buyerId === user.id) throw ApiError.badRequest('Người mua phải là người khác');
    const buyer = await tx.query(
      `SELECT u.UserId AS id, u.Status AS status,
         (SELECT COUNT(*) FROM dbo.Appointments a WHERE a.CarId = @carId AND a.BuyerId = u.UserId AND a.Status IN ('PENDING', 'CONFIRMED', 'COMPLETED')) +
         (SELECT COUNT(*) FROM dbo.Conversations cv WHERE cv.CarId = @carId AND cv.BuyerId = u.UserId) AS interactions
       FROM dbo.Users u WHERE u.UserId = @buyerId`,
      { carId, buyerId }
    );
    const b = buyer.recordset[0];
    if (!b || b.status !== 'ACTIVE') throw ApiError.badRequest('Người mua không tồn tại hoặc đã bị khóa');
    if (b.interactions === 0) throw ApiError.badRequest('Chỉ chọn được người mua đã đặt lịch hoặc nhắn tin về xe này');
    if (appointmentId) {
      const a = await tx.query('SELECT COUNT(*) AS ok FROM dbo.Appointments WHERE AppointmentId = @appointmentId AND CarId = @carId AND BuyerId = @buyerId', { appointmentId, carId, buyerId });
      if (!a.recordset[0].ok) throw ApiError.badRequest('Lịch hẹn không thuộc người mua và xe này');
    }
    const active = await tx.query(
      "SELECT COUNT(*) AS total FROM dbo.Transactions WITH (UPDLOCK, HOLDLOCK) WHERE CarId = @carId AND Status IN ('PENDING', 'COMPLETED')",
      { carId }
    );
    if (active.recordset[0].total > 0) throw ApiError.conflict('Xe đã có giao dịch đang chờ xác nhận hoặc đã hoàn thành');
    const inserted = await tx.query(
      `INSERT INTO dbo.Transactions (CarId, BuyerId, AppointmentId, AgreedPrice, Note)
       OUTPUT INSERTED.TransactionId AS id
       VALUES (@carId, @buyerId, @appointmentId, @agreedPrice, @note)`,
      { carId, buyerId, appointmentId: appointmentId || null, agreedPrice: { type: db.sql.Decimal(18, 2), value: agreedPrice }, note: note || null }
    );
    const id = inserted.recordset[0].id;
    await addHistory(tx, id, null, 'PENDING', user.id, 'Showroom tạo giao dịch');
    return { id, car };
  });
  await notificationService.notify(buyerId, {
    type: 'TRANSACTION_CREATED', title: 'Xác nhận giao dịch mua xe',
    content: `Showroom TUAN ANH 88 đã tạo giao dịch xe ${created.car.title} với giá ${fmtMoney(agreedPrice)}. Vui lòng xác nhận khi đã nhận xe.`,
    linkUrl: '/account/transactions.html',
  });
  await audit.log({ userId: user.id, action: 'TRANSACTION_CREATE', entityType: 'Transaction', entityId: created.id, details: { carId, buyerId, agreedPrice }, ip: client.ip, userAgent: client.userAgent });
  return { id: created.id, status: 'PENDING', carStatus: created.car.status };
}

async function list(user, { role, status, page, pageSize }) {
  const params = { userId: user.id, offset: (page - 1) * pageSize, pageSize };
  const where = [role === 'seller' ? 'c.SellerId = @userId' : 't.BuyerId = @userId'];
  if (status) {
    params.status = status;
    where.push('t.Status = @status');
  }
  const result = await db.query(
    `SELECT t.TransactionId AS id, t.Status AS status, t.AgreedPrice AS agreedPrice, t.Note AS note,
            t.CreatedAt AS createdAt, t.CompletedAt AS completedAt, t.CancelledAt AS cancelledAt,
            c.CarId AS carId, c.Title AS carTitle, c.Status AS carStatus,
            (SELECT TOP (1) ImageUrl FROM dbo.CarImages ci WHERE ci.CarId = c.CarId ORDER BY ci.IsPrimary DESC, ci.SortOrder) AS thumbnailUrl,
            buyer.UserId AS buyerId, buyer.FullName AS buyerName, seller.UserId AS sellerId, seller.FullName AS sellerName,
            r.ReviewId AS reviewId, r.Rating AS reviewRating,
            COUNT(*) OVER() AS totalCount
     FROM dbo.Transactions t
     JOIN dbo.Cars c ON c.CarId = t.CarId
     JOIN dbo.Users buyer ON buyer.UserId = t.BuyerId
     JOIN dbo.Users seller ON seller.UserId = c.SellerId
     LEFT JOIN dbo.Reviews r ON r.TransactionId = t.TransactionId
     WHERE ${where.join(' AND ')}
     ORDER BY CASE t.Status WHEN 'PENDING' THEN 0 ELSE 1 END, t.CreatedAt DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    params
  );
  const rows = result.recordset;
  return pageResult(rows.map(({ totalCount, ...r }) => ({
    ...r,
    agreedPrice: Number(r.agreedPrice),
    canReview: role !== 'seller' && r.status === 'COMPLETED' && !r.reviewId,
  })), rows.length ? rows[0].totalCount : 0, { page, pageSize });
}

async function history(transactionId, user) {
  const result = await db.query(
    `SELECT t.BuyerId AS buyerId, c.SellerId AS sellerId FROM dbo.Transactions t JOIN dbo.Cars c ON c.CarId = t.CarId WHERE t.TransactionId = @id;
     SELECT h.HistoryId AS id, h.FromStatus AS fromStatus, h.ToStatus AS toStatus, h.Note AS note, h.ChangedAt AS changedAt,
            u.FullName AS changedByName
     FROM dbo.TransactionStatusHistory h LEFT JOIN dbo.Users u ON u.UserId = h.ChangedBy
     WHERE h.TransactionId = @id ORDER BY h.ChangedAt, h.HistoryId;`,
    { id: transactionId }
  );
  const t = result.recordsets[0][0];
  if (!t) throw ApiError.notFound('Không tìm thấy giao dịch');
  const allowed = t.buyerId === user.id || t.sellerId === user.id || user.permissions.has('transaction.view');
  if (!allowed) throw ApiError.forbidden();
  return result.recordsets[1].map((h) => ({ ...h, id: Number(h.id) }));
}

async function loadForUpdate(tx, transactionId) {
  const result = await tx.query(
    `SELECT t.TransactionId AS id, t.CarId AS carId, t.BuyerId AS buyerId, t.Status AS status, t.AgreedPrice AS agreedPrice,
            c.SellerId AS sellerId, c.Status AS carStatus, c.Title AS carTitle
     FROM dbo.Transactions t WITH (UPDLOCK, ROWLOCK) JOIN dbo.Cars c ON c.CarId = t.CarId
     WHERE t.TransactionId = @id`,
    { id: transactionId }
  );
  const t = result.recordset[0];
  if (!t) throw ApiError.notFound('Không tìm thấy giao dịch');
  return t;
}

/** Người mua xác nhận đã nhận xe: giao dịch hoàn thành, xe chuyển Đã bán, các lịch hẹn khác bị hủy */
async function confirmByBuyer(transactionId, user, client) {
  const carService = require('./car.service');
  const out = await db.withTransaction(async (tx) => {
    const t = await loadForUpdate(tx, transactionId);
    if (t.buyerId !== user.id) throw ApiError.forbidden('Chỉ người mua của giao dịch mới xác nhận được');
    if (t.status !== 'PENDING') throw ApiError.conflict('Giao dịch không còn ở trạng thái chờ xác nhận');
    await tx.query(
      "UPDATE dbo.Transactions SET Status = 'COMPLETED', CompletedAt = SYSUTCDATETIME() WHERE TransactionId = @id",
      { id: t.id }
    );
    await addHistory(tx, t.id, 'PENDING', 'COMPLETED', user.id, 'Người mua xác nhận đã nhận xe');
    await tx.query(
      `UPDATE dbo.Cars SET Status = 'SOLD', SoldAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
       WHERE CarId = @carId AND Status <> 'SOLD'`,
      { carId: t.carId }
    );
    // Lịch hẹn của chính người mua với xe này coi như hoàn thành, của người khác thì hủy
    await tx.query(
      `UPDATE dbo.Appointments SET Status = 'COMPLETED', CompletedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
       WHERE CarId = @carId AND BuyerId = @buyerId AND Status = 'CONFIRMED'`,
      { carId: t.carId, buyerId: t.buyerId }
    );
    const cancelled = await carService.cancelOpenAppointments(tx, t.carId, t.sellerId, 'Xe đã được bán');
    return { t, cancelled };
  });
  await notificationService.notify(out.t.sellerId, {
    type: 'TRANSACTION_COMPLETED', title: 'Giao dịch đã hoàn thành',
    content: `Người mua đã xác nhận giao dịch xe ${out.t.carTitle}. Tin đăng chuyển sang Đã bán.`, linkUrl: '/seller/transactions.html',
  });
  for (const a of out.cancelled) {
    await notificationService.notify(a.buyerId, {
      type: 'APPOINTMENT_CANCELLED', title: 'Lịch hẹn đã bị hủy', content: `Xe ${out.t.carTitle} đã được bán.`, linkUrl: '/account/appointments.html',
    });
  }
  await audit.log({ userId: user.id, action: 'TRANSACTION_COMPLETE', entityType: 'Transaction', entityId: out.t.id, ip: client.ip, userAgent: client.userAgent });
  return { id: out.t.id, status: 'COMPLETED' };
}

/** Hủy giao dịch đang chờ: người mua từ chối, người bán rút lại, hoặc quản trị viên hủy */
async function cancel(transactionId, user, note, client, { asAdmin = false } = {}) {
  const t = await db.withTransaction(async (tx) => {
    const row = await loadForUpdate(tx, transactionId);
    const isParty = row.buyerId === user.id || row.sellerId === user.id;
    if (!asAdmin && !isParty) throw ApiError.forbidden();
    if (row.status !== 'PENDING') throw ApiError.conflict('Chỉ hủy được giao dịch đang chờ xác nhận');
    await tx.query(
      "UPDATE dbo.Transactions SET Status = 'CANCELLED', CancelledAt = SYSUTCDATETIME() WHERE TransactionId = @id",
      { id: row.id }
    );
    const who = asAdmin ? 'Quản trị viên hủy' : row.buyerId === user.id ? 'Người mua từ chối' : 'Showroom hủy';
    await addHistory(tx, row.id, 'PENDING', 'CANCELLED', user.id, note ? `${who}: ${note}` : who);
    return row;
  });
  const targets = asAdmin ? [t.buyerId, t.sellerId] : [t.buyerId === user.id ? t.sellerId : t.buyerId];
  for (const uid of targets) {
    await notificationService.notify(uid, {
      type: 'TRANSACTION_CANCELLED', title: 'Giao dịch đã bị hủy',
      content: `Giao dịch xe ${t.carTitle} đã bị hủy${note ? `: ${note}` : ''}.`,
      linkUrl: uid === t.sellerId ? '/seller/transactions.html' : '/account/transactions.html',
    });
  }
  await audit.log({ userId: user.id, action: asAdmin ? 'ADMIN_TRANSACTION_CANCEL' : 'TRANSACTION_CANCEL', entityType: 'Transaction', entityId: t.id, details: note ? { note } : null, ip: client.ip, userAgent: client.userAgent });
  return { id: t.id, status: 'CANCELLED' };
}

module.exports = { create, list, history, confirmByBuyer, cancel };
