'use strict';
const { overlaps, vietnamHour, validateBookingTime } = require('../../src/utils/schedule');

describe('Kiểm tra lịch hẹn xem xe', () => {
  // Mốc cố định: 01/06/2026 08:00 giờ Việt Nam (01:00 giờ quốc tế)
  const now = new Date('2026-06-01T01:00:00Z');

  test('hai khung giờ trùng nhau', () => {
    expect(overlaps('2026-06-02T02:00:00Z', 60, '2026-06-02T02:30:00Z', 60)).toBe(true);
  });

  test('hai khung giờ nối tiếp không bị coi là trùng', () => {
    expect(overlaps('2026-06-02T02:00:00Z', 60, '2026-06-02T03:00:00Z', 60)).toBe(false);
  });

  test('đổi sang giờ Việt Nam', () => {
    expect(vietnamHour('2026-06-02T02:30:00Z')).toBe(9.5);
    expect(vietnamHour('2026-06-02T20:00:00Z')).toBe(3);
  });

  test('chấp nhận lịch hợp lệ trong khung 7 giờ đến 20 giờ', () => {
    expect(validateBookingTime('2026-06-02T02:00:00Z', now)).toBeNull(); // 9 giờ sáng hôm sau
  });

  test('từ chối lịch quá gần, quá xa hoặc ngoài giờ', () => {
    expect(validateBookingTime('2026-06-01T01:30:00Z', now)).toMatch(/ít nhất 1 giờ/);
    expect(validateBookingTime('2026-09-01T02:00:00Z', now)).toMatch(/trong vòng/);
    expect(validateBookingTime('2026-06-02T13:30:00Z', now)).toMatch(/7 giờ đến 20 giờ/); // 20 giờ 30
    expect(validateBookingTime('2026-06-01T22:00:00Z', now)).toMatch(/7 giờ đến 20 giờ/); // 5 giờ sáng
    expect(validateBookingTime('khong-phai-ngay', now)).toMatch(/không hợp lệ/);
  });
});
