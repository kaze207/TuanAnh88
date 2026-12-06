'use strict';
const { getPaging, pageResult, toInt } = require('../../src/utils/http');
const { createToken, isValidToken } = require('../../src/middleware/csrf');
const { parseDurationMs } = require('../../src/middleware/auth');
const { parseBudget } = require('../../src/services/chatbot.service');

describe('Phân trang', () => {
  test('giá trị mặc định và giới hạn tối đa', () => {
    expect(getPaging({})).toEqual({ page: 1, pageSize: 12, offset: 0 });
    expect(getPaging({ page: '3', pageSize: '20' })).toEqual({ page: 3, pageSize: 20, offset: 40 });
    expect(getPaging({ page: '-5', pageSize: '999' })).toEqual({ page: 1, pageSize: 50, offset: 0 });
  });

  test('tính tổng số trang', () => {
    expect(pageResult([], 0, { page: 1, pageSize: 12 }).pagination.totalPages).toBe(1);
    expect(pageResult([], 25, { page: 1, pageSize: 12 }).pagination.totalPages).toBe(3);
  });

  test('chỉ nhận số nguyên dương', () => {
    expect(toInt('7')).toBe(7);
    expect(toInt('0')).toBeNull();
    expect(toInt('abc')).toBeNull();
  });
});

describe('Mã chống giả mạo yêu cầu (CSRF)', () => {
  test('mã do máy chủ tạo thì hợp lệ', () => {
    expect(isValidToken(createToken())).toBe(true);
  });

  test('mã tự bịa, bị sửa hoặc sai kiểu đều bị từ chối', () => {
    const token = createToken();
    const [raw] = token.split('.');
    expect(isValidToken(`${raw}.chu-ky-gia`)).toBe(false);
    expect(isValidToken(`khac${token}`)).toBe(false);
    expect(isValidToken('')).toBe(false);
    expect(isValidToken(undefined)).toBe(false);
    expect(isValidToken('a'.repeat(500))).toBe(false);
  });
});

describe('Thời hạn đăng nhập', () => {
  test('đọc đúng đơn vị ngày, giờ, phút', () => {
    expect(parseDurationMs('7d')).toBe(7 * 86400000);
    expect(parseDurationMs('12h')).toBe(12 * 3600000);
    expect(parseDurationMs('30m')).toBe(30 * 60000);
    expect(parseDurationMs('sai')).toBe(7 * 86400000);
  });
});

describe('Trợ lý hỏi đáp hiểu ngân sách trong câu hỏi', () => {
  test('dưới, trên, khoảng và mức xấp xỉ', () => {
    expect(parseBudget('Tìm xe dưới 500 triệu')).toEqual({ min: null, max: 500000000 });
    expect(parseBudget('xe trên 1 tỷ')).toEqual({ min: 1000000000, max: null });
    expect(parseBudget('từ 400 đến 600 triệu')).toEqual({ min: 400000000, max: 600000000 });
    expect(parseBudget('tầm 1,2 tỷ')).toEqual({ min: 1020000000, max: 1380000000 });
  });

  test('không có số tiền thì trả về rỗng', () => {
    expect(parseBudget('xe gia đình 7 chỗ')).toBeNull();
  });
});
