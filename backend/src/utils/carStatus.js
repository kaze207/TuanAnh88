'use strict';
/**
 * Máy trạng thái của tin đăng: DRAFT -> PENDING -> APPROVED / REJECTED -> HIDDEN / SOLD
 * Tách riêng thành hàm thuần để kiểm thử tự động.
 */
const { CAR_STATUS: S } = require('../config/constants');

const PUBLIC_STATUSES = new Set([S.APPROVED, S.SOLD]);

function isPubliclyVisible(status) {
  return PUBLIC_STATUSES.has(status);
}

function canEdit(status) {
  return status !== S.SOLD;
}

/**
 * Trạng thái sau khi chủ tin sửa tin.
 * - Nháp: giữ nháp, trừ khi chọn gửi duyệt.
 * - Đã duyệt, đang ẩn, bị từ chối: quay về chờ duyệt (tránh sửa nội dung sau khi được duyệt).
 */
function statusAfterOwnerEdit(status, submitForReview) {
  if (status === S.DRAFT) return submitForReview ? S.PENDING : S.DRAFT;
  if (status === S.REJECTED) return submitForReview ? S.PENDING : S.REJECTED;
  if ([S.PENDING, S.APPROVED, S.HIDDEN].includes(status)) return S.PENDING;
  throw new Error(`Không thể sửa tin ở trạng thái ${status}`);
}

function canSubmit(status) {
  return status === S.DRAFT || status === S.REJECTED;
}

function canOwnerHide(status) {
  return status === S.APPROVED;
}

function canOwnerUnhide(status, hiddenByModerator) {
  return status === S.HIDDEN && !hiddenByModerator;
}

function canMarkSold(status, hiddenByModerator) {
  return status === S.APPROVED || (status === S.HIDDEN && !hiddenByModerator);
}

function canDelete(status) {
  return status === S.DRAFT;
}

/** Ảnh thay đổi trên tin đã duyệt thì phải duyệt lại */
function statusAfterOwnerImageChange(status) {
  return status === S.APPROVED || status === S.HIDDEN ? S.PENDING : status;
}

const MODERATION = Object.freeze({
  APPROVE: { from: [S.PENDING], to: S.APPROVED },
  REJECT: { from: [S.PENDING], to: S.REJECTED },
  HIDE: { from: [S.APPROVED], to: S.HIDDEN },
  UNHIDE: { from: [S.HIDDEN], to: S.APPROVED },
});

function moderationTarget(action, status) {
  const rule = MODERATION[action];
  if (!rule) return null;
  return rule.from.includes(status) ? rule.to : null;
}

const STATUS_LABELS = Object.freeze({
  DRAFT: 'Bản nháp',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đang hiển thị',
  REJECTED: 'Bị từ chối',
  HIDDEN: 'Đang ẩn',
  SOLD: 'Đã bán',
});

module.exports = {
  isPubliclyVisible,
  canEdit,
  statusAfterOwnerEdit,
  canSubmit,
  canOwnerHide,
  canOwnerUnhide,
  canMarkSold,
  canDelete,
  statusAfterOwnerImageChange,
  moderationTarget,
  STATUS_LABELS,
};
