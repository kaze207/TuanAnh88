'use strict';
/** Hàm thuần kiểm tra lịch hẹn (dễ kiểm thử) */
const { APPOINTMENT_DURATION_MINUTES, APPOINTMENT_MAX_DAYS_AHEAD } = require('../config/constants');

/** Hai khoảng [startA, startA+durA) và [startB, startB+durB) có giao nhau không */
function overlaps(startA, durationA, startB, durationB) {
  const a1 = new Date(startA).getTime();
  const a2 = a1 + durationA * 60000;
  const b1 = new Date(startB).getTime();
  const b2 = b1 + durationB * 60000;
  return a1 < b2 && b1 < a2;
}

/** Giờ địa phương Việt Nam (UTC+7) của một thời điểm */
function vietnamHour(date) {
  const d = new Date(date);
  return (d.getUTCHours() + 7) % 24 + d.getUTCMinutes() / 60;
}

/**
 * Kiểm tra thời gian đặt lịch hợp lệ: ở tương lai (ít nhất 1 giờ nữa), không quá 60 ngày,
 * trong khung 7:00 - 20:00 giờ Việt Nam. Trả về thông báo lỗi hoặc null.
 */
function validateBookingTime(scheduledAt, now = new Date()) {
  const t = new Date(scheduledAt).getTime();
  if (Number.isNaN(t)) return 'Thời gian hẹn không hợp lệ';
  if (t < now.getTime() + 60 * 60000) return 'Vui lòng đặt lịch trước ít nhất 1 giờ';
  if (t > now.getTime() + APPOINTMENT_MAX_DAYS_AHEAD * 86400000) return `Chỉ đặt lịch trong vòng ${APPOINTMENT_MAX_DAYS_AHEAD} ngày tới`;
  const hour = vietnamHour(scheduledAt);
  if (hour < 7 || hour + APPOINTMENT_DURATION_MINUTES / 60 > 20) return 'Chỉ nhận lịch xem xe trong khung 7 giờ đến 20 giờ';
  return null;
}

module.exports = { overlaps, vietnamHour, validateBookingTime };
