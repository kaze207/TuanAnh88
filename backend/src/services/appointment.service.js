'use strict';
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const { validateBookingTime } = require('../utils/schedule');
const { APPOINTMENT_DURATION_MINUTES } = require('../config/constants');
const notificationService = require('./notification.service');
const audit = require('./audit.service');

const fmtVN = (date) => new Date(date).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

async function create(user, { carId, scheduledAt, note }, client) {
  const timeError = validateBookingTime(scheduledAt);
  if (timeError) throw ApiError.badRequest(timeError);

  const appointment = await db.withTransaction(async (tx) => {
    const carResult = await tx.query(
      `SELECT c.CarId AS id, c.SellerId AS sellerId, c.Status AS status, c.Title AS title, u.Status AS sellerStatus
       FROM dbo.Cars c WITH (UPDLOCK, ROWLOCK) JOIN dbo.Users u ON u.UserId = c.SellerId WHERE c.CarId = @carId`,
      { carId }
    );
    const car = carResult.recordset[0];
    if (!car) throw ApiError.notFound('Không tìm thấy xe');
    // Quy tắc: không cho đặt lịch với xe đã bán
    if (car.status === 'SOLD') throw ApiError.conflict('Xe đã bán, không thể đặt lịch xem xe', 'CAR_SOLD');
    if (car.status !== 'APPROVED' || car.sellerStatus !== 'ACTIVE') throw ApiError.conflict('Tin đăng hiện không nhận lịch hẹn');
    if (car.sellerId === user.id) throw ApiError.badRequest('Bạn không thể đặt lịch xem xe của chính mình');

    const existing = await tx.query(
      `SELECT COUNT(*) AS total FROM dbo.Appointments
       WHERE CarId = @carId AND BuyerId = @buyerId AND Status IN ('PENDING', 'CONFIRMED')`,
      { carId, buyerId: user.id }
    );
    if (existing.recordset[0].total > 0) {
      throw ApiError.conflict('Bạn đã có lịch hẹn đang chờ hoặc đã xác nhận cho xe này', 'APPOINTMENT_EXISTS');
    }
    const inserted = await tx.query(
      `INSERT INTO dbo.Appointments (CarId, BuyerId, ScheduledAt, DurationMinutes, Note)
       OUTPUT INSERTED.AppointmentId AS id
       VALUES (@carId, @buyerId, @scheduledAt, @duration, @note)`,
      { carId, buyerId: user.id, scheduledAt: { type: db.sql.DateTime2(0), value: new Date(scheduledAt) }, duration: APPOINTMENT_DURATION_MINUTES, note: note || null }
    );
    return { id: inserted.recordset[0].id, car };
  });
  await notificationService.notify(appointment.car.sellerId, {
    type: 'APPOINTMENT_NEW',
    title: 'Có lịch hẹn xem xe mới',
    content: `${user.fullName} muốn xem xe ${appointment.car.title} lúc ${fmtVN(scheduledAt)}.`,
    linkUrl: '/seller/appointments.html',
  });
  await audit.log({ userId: user.id, action: 'APPOINTMENT_CREATE', entityType: 'Appointment', entityId: appointment.id, ip: client.ip, userAgent: client.userAgent });
  return { id: appointment.id, status: 'PENDING' };
}

async function list(user, { role, status, page, pageSize }) {
  const params = { userId: user.id, offset: (page - 1) * pageSize, pageSize };
  const where = [role === 'seller' ? 'c.SellerId = @userId' : 'a.BuyerId = @userId'];
  if (status) {
    params.status = status;
    where.push('a.Status = @status');
  }
  const result = await db.query(
    `SELECT a.AppointmentId AS id, a.ScheduledAt AS scheduledAt, a.DurationMinutes AS durationMinutes, a.Note AS note,
            a.Status AS status, a.CancelReason AS cancelReason, a.CancelledBy AS cancelledBy, a.CreatedAt AS createdAt,
            a.ConfirmedAt AS confirmedAt, a.CompletedAt AS completedAt, a.CancelledAt AS cancelledAt,
            c.CarId AS carId, c.Title AS carTitle, c.Price AS carPrice, c.Status AS carStatus, c.AddressLine AS addressLine,
            p.Name AS provinceName, d.Name AS districtName,
            (SELECT TOP (1) ImageUrl FROM dbo.CarImages ci WHERE ci.CarId = c.CarId ORDER BY ci.IsPrimary DESC, ci.SortOrder) AS thumbnailUrl,
            buyer.UserId AS buyerId, buyer.FullName AS buyerName, buyer.Phone AS buyerPhone,
            seller.UserId AS sellerId, seller.FullName AS sellerName, seller.Phone AS sellerPhone,
            COUNT(*) OVER() AS totalCount
     FROM dbo.Appointments a
     JOIN dbo.Cars c ON c.CarId = a.CarId
     JOIN dbo.Provinces p ON p.ProvinceId = c.ProvinceId
     LEFT JOIN dbo.Districts d ON d.DistrictId = c.DistrictId
     JOIN dbo.Users buyer ON buyer.UserId = a.BuyerId
     JOIN dbo.Users seller ON seller.UserId = c.SellerId
     WHERE ${where.join(' AND ')}
     ORDER BY CASE a.Status WHEN 'PENDING' THEN 0 WHEN 'CONFIRMED' THEN 1 ELSE 2 END, a.ScheduledAt DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    params
  );
  const rows = result.recordset;
  return pageResult(rows.map(({ totalCount, ...r }) => ({ ...r, carPrice: Number(r.carPrice) })), rows.length ? rows[0].totalCount : 0, { page, pageSize });
}

async function load(tx, appointmentId, lock = true) {
  const result = await tx.query(
    `SELECT a.AppointmentId AS id, a.CarId AS carId, a.BuyerId AS buyerId, a.ScheduledAt AS scheduledAt,
            a.DurationMinutes AS durationMinutes, a.Status AS status, c.SellerId AS sellerId, c.Title AS carTitle, c.Status AS carStatus
     FROM dbo.Appointments a ${lock ? 'WITH (UPDLOCK, ROWLOCK)' : ''}
     JOIN dbo.Cars c ON c.CarId = a.CarId
     WHERE a.AppointmentId = @id`,
    { id: appointmentId }
  );
  const row = result.recordset[0];
  if (!row) throw ApiError.notFound('Không tìm thấy lịch hẹn');
  return row;
}

/** Người bán xác nhận lịch: kiểm tra trùng khung giờ với các lịch đã xác nhận khác */
async function confirm(appointmentId, user, client) {
  const appt = await db.withTransaction(async (tx) => {
    const a = await load(tx, appointmentId);
    if (a.sellerId !== user.id) throw ApiError.forbidden('Chỉ showroom TUAN ANH 88 mới xác nhận được lịch hẹn');
    if (a.status !== 'PENDING') throw ApiError.conflict('Chỉ xác nhận được lịch đang chờ');
    if (a.carStatus === 'SOLD') throw ApiError.conflict('Xe đã bán, không thể xác nhận lịch hẹn', 'CAR_SOLD');
    if (new Date(a.scheduledAt).getTime() < Date.now()) throw ApiError.conflict('Lịch hẹn đã qua thời gian, hãy từ chối hoặc hẹn lại');
    // Khóa phạm vi các lịch đã xác nhận của người bán để hai yêu cầu đồng thời không cùng lọt qua
    const conflict = await tx.query(
      `SELECT TOP (1) a2.AppointmentId AS id, a2.ScheduledAt AS scheduledAt, c2.Title AS carTitle
       FROM dbo.Appointments a2 WITH (UPDLOCK, HOLDLOCK)
       JOIN dbo.Cars c2 ON c2.CarId = a2.CarId
       WHERE c2.SellerId = @sellerId AND a2.Status = 'CONFIRMED' AND a2.AppointmentId <> @id
         AND a2.ScheduledAt < DATEADD(MINUTE, @duration, @start)
         AND DATEADD(MINUTE, a2.DurationMinutes, a2.ScheduledAt) > @start`,
      { sellerId: a.sellerId, id: a.id, duration: a.durationMinutes, start: { type: db.sql.DateTime2(0), value: a.scheduledAt } }
    );
    if (conflict.recordset[0]) {
      const c = conflict.recordset[0];
      throw ApiError.conflict(`Trùng khung giờ với lịch đã xác nhận lúc ${fmtVN(c.scheduledAt)} (xe ${c.carTitle}). Hãy từ chối hoặc đề nghị giờ khác.`, 'TIME_CONFLICT');
    }
    await tx.query(
      `UPDATE dbo.Appointments SET Status = 'CONFIRMED', ConfirmedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
       WHERE AppointmentId = @id`,
      { id: a.id }
    );
    return a;
  });
  await notificationService.notify(appt.buyerId, {
    type: 'APPOINTMENT_CONFIRMED', title: 'Lịch hẹn đã được xác nhận',
    content: `Showroom TUAN ANH 88 đã xác nhận lịch xem xe ${appt.carTitle} lúc ${fmtVN(appt.scheduledAt)}.`, linkUrl: '/account/appointments.html',
  });
  await audit.log({ userId: user.id, action: 'APPOINTMENT_CONFIRM', entityType: 'Appointment', entityId: appt.id, ip: client.ip, userAgent: client.userAgent });
  return { id: appt.id, status: 'CONFIRMED' };
}

/** Từ chối (người bán) hoặc hủy (người mua / người bán) — đều chuyển sang CANCELLED */
async function cancel(appointmentId, user, reason, client, { asSellerReject = false } = {}) {
  const appt = await db.withTransaction(async (tx) => {
    const a = await load(tx, appointmentId);
    const isSeller = a.sellerId === user.id;
    const isBuyer = a.buyerId === user.id;
    if (asSellerReject && !isSeller) throw ApiError.forbidden('Chỉ showroom TUAN ANH 88 mới từ chối được lịch hẹn');
    if (!isSeller && !isBuyer) throw ApiError.forbidden('Bạn không thuộc lịch hẹn này');
    if (asSellerReject && a.status !== 'PENDING') throw ApiError.conflict('Chỉ từ chối được lịch đang chờ');
    if (!['PENDING', 'CONFIRMED'].includes(a.status)) throw ApiError.conflict('Lịch hẹn này không thể hủy nữa');
    await tx.query(
      `UPDATE dbo.Appointments
       SET Status = 'CANCELLED', CancelReason = @reason, CancelledBy = @userId, CancelledAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
       WHERE AppointmentId = @id`,
      { id: a.id, reason: reason || (asSellerReject ? 'Showroom từ chối lịch hẹn' : null), userId: user.id }
    );
    return { ...a, isSeller };
  });
  const notifyUser = appt.isSeller ? appt.buyerId : appt.sellerId;
  await notificationService.notify(notifyUser, {
    type: asSellerReject ? 'APPOINTMENT_REJECTED' : 'APPOINTMENT_CANCELLED',
    title: asSellerReject ? 'Lịch hẹn bị từ chối' : 'Lịch hẹn đã bị hủy',
    content: `Lịch xem xe ${appt.carTitle} lúc ${fmtVN(appt.scheduledAt)}${reason ? `. Lý do: ${reason}` : ''}`,
    linkUrl: appt.isSeller ? '/account/appointments.html' : '/seller/appointments.html',
  });
  await audit.log({ userId: user.id, action: asSellerReject ? 'APPOINTMENT_REJECT' : 'APPOINTMENT_CANCEL', entityType: 'Appointment', entityId: appt.id, details: reason ? { reason } : null, ip: client.ip, userAgent: client.userAgent });
  return { id: appt.id, status: 'CANCELLED' };
}

async function complete(appointmentId, user, client) {
  const appt = await db.withTransaction(async (tx) => {
    const a = await load(tx, appointmentId);
    if (a.sellerId !== user.id) throw ApiError.forbidden('Chỉ showroom TUAN ANH 88 mới đánh dấu hoàn thành được');
    if (a.status !== 'CONFIRMED') throw ApiError.conflict('Chỉ hoàn thành được lịch đã xác nhận');
    if (new Date(a.scheduledAt).getTime() > Date.now()) throw ApiError.conflict('Chưa đến giờ hẹn, chưa thể đánh dấu hoàn thành');
    await tx.query(
      `UPDATE dbo.Appointments SET Status = 'COMPLETED', CompletedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
       WHERE AppointmentId = @id`,
      { id: a.id }
    );
    return a;
  });
  await notificationService.notify(appt.buyerId, {
    type: 'APPOINTMENT_COMPLETED', title: 'Buổi xem xe đã hoàn thành',
    content: `Cảm ơn bạn đã xem xe ${appt.carTitle}.`, linkUrl: '/account/appointments.html',
  });
  await audit.log({ userId: user.id, action: 'APPOINTMENT_COMPLETE', entityType: 'Appointment', entityId: appt.id, ip: client.ip, userAgent: client.userAgent });
  return { id: appt.id, status: 'COMPLETED' };
}

module.exports = { create, list, confirm, cancel, complete };
