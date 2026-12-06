'use strict';
const s = require('../../src/utils/carStatus');

describe('Máy trạng thái tin đăng', () => {
  test('chỉ tin đã duyệt và đã bán mới hiện công khai', () => {
    expect(s.isPubliclyVisible('APPROVED')).toBe(true);
    expect(s.isPubliclyVisible('SOLD')).toBe(true);
    ['DRAFT', 'PENDING', 'REJECTED', 'HIDDEN'].forEach((st) => expect(s.isPubliclyVisible(st)).toBe(false));
  });

  test('sửa tin đã duyệt thì phải duyệt lại', () => {
    expect(s.statusAfterOwnerEdit('APPROVED', false)).toBe('PENDING');
    expect(s.statusAfterOwnerEdit('HIDDEN', false)).toBe('PENDING');
    expect(s.statusAfterOwnerEdit('PENDING', false)).toBe('PENDING');
  });

  test('bản nháp và tin bị từ chối chỉ gửi duyệt khi người bán chọn gửi', () => {
    expect(s.statusAfterOwnerEdit('DRAFT', false)).toBe('DRAFT');
    expect(s.statusAfterOwnerEdit('DRAFT', true)).toBe('PENDING');
    expect(s.statusAfterOwnerEdit('REJECTED', false)).toBe('REJECTED');
    expect(s.statusAfterOwnerEdit('REJECTED', true)).toBe('PENDING');
  });

  test('tin đã bán không được sửa', () => {
    expect(s.canEdit('SOLD')).toBe(false);
    expect(() => s.statusAfterOwnerEdit('SOLD', true)).toThrow();
  });

  test('tin bị quản trị viên ẩn thì người bán không tự hiện lại hoặc đánh dấu đã bán', () => {
    expect(s.canOwnerUnhide('HIDDEN', true)).toBe(false);
    expect(s.canOwnerUnhide('HIDDEN', false)).toBe(true);
    expect(s.canMarkSold('HIDDEN', true)).toBe(false);
    expect(s.canMarkSold('APPROVED', false)).toBe(true);
  });

  test('chỉ xóa được bản nháp, chỉ gửi duyệt được nháp hoặc tin bị từ chối', () => {
    expect(s.canDelete('DRAFT')).toBe(true);
    expect(s.canDelete('APPROVED')).toBe(false);
    expect(s.canSubmit('DRAFT')).toBe(true);
    expect(s.canSubmit('REJECTED')).toBe(true);
    expect(s.canSubmit('APPROVED')).toBe(false);
  });

  test('đổi ảnh trên tin đã duyệt thì phải duyệt lại', () => {
    expect(s.statusAfterOwnerImageChange('APPROVED')).toBe('PENDING');
    expect(s.statusAfterOwnerImageChange('DRAFT')).toBe('DRAFT');
  });

  test('quy tắc kiểm duyệt của quản trị viên', () => {
    expect(s.moderationTarget('APPROVE', 'PENDING')).toBe('APPROVED');
    expect(s.moderationTarget('REJECT', 'PENDING')).toBe('REJECTED');
    expect(s.moderationTarget('HIDE', 'APPROVED')).toBe('HIDDEN');
    expect(s.moderationTarget('UNHIDE', 'HIDDEN')).toBe('APPROVED');
    expect(s.moderationTarget('APPROVE', 'SOLD')).toBeNull();
    expect(s.moderationTarget('KHONG_CO', 'PENDING')).toBeNull();
  });
});
