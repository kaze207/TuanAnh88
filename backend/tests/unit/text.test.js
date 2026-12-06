'use strict';
const { removeVietnameseTones, normalizeSearch, slugify, escapeLike, buildCarSearchText } = require('../../src/utils/text');

describe('Xử lý chữ tiếng Việt cho tìm kiếm', () => {
  test('bỏ dấu tiếng Việt, kể cả chữ đ và Đ', () => {
    expect(removeVietnameseTones('Xe gia đình Đà Nẵng')).toBe('Xe gia dinh Da Nang');
    expect(removeVietnameseTones('Hưng Yên, Thừa Thiên Huế')).toBe('Hung Yen, Thua Thien Hue');
  });

  test('giá trị rỗng trả về chuỗi rỗng', () => {
    expect(removeVietnameseTones(null)).toBe('');
    expect(removeVietnameseTones(undefined)).toBe('');
  });

  test('chuẩn hóa từ khóa: chữ thường, bỏ ký tự lạ, gộp khoảng trắng', () => {
    expect(normalizeSearch('  TOYOTA   Vios!!  2020 ')).toBe('toyota vios 2020');
    expect(normalizeSearch('Xe Gia Đình')).toBe(normalizeSearch('xe gia dinh'));
  });

  test('tạo đường dẫn thân thiện', () => {
    expect(slugify('Toyota Vios 1.5G 2020 - Hà Nội')).toBe('toyota-vios-1-5g-2020-ha-noi');
    expect(slugify('!!!')).toBe('xe');
    expect(slugify('a'.repeat(200)).length).toBeLessThanOrEqual(80);
  });

  test('thoát ký tự đặc biệt của LIKE để chống tìm kiếm sai', () => {
    expect(escapeLike('100%_[x]')).toBe('100[%][_][[]x]');
  });

  test('ghép chuỗi tìm kiếm của tin đăng, bỏ qua trường trống', () => {
    const text = buildCarSearchText({
      title: 'Bán Mazda 3 chính chủ',
      brandName: 'Mazda',
      modelName: 'Mazda 3',
      version: '',
      year: 2021,
      color: 'Đỏ',
      provinceName: 'Hà Nội',
    });
    expect(text).toBe('ban mazda 3 chinh chu mazda mazda 3 2021 do ha noi');
    expect(buildCarSearchText({ title: 'x'.repeat(1000) }).length).toBeLessThanOrEqual(600);
  });
});
