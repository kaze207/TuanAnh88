'use strict';

const CAR_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  HIDDEN: 'HIDDEN',
  SOLD: 'SOLD',
});

const APPOINTMENT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
});

const TRANSACTION_STATUS = Object.freeze({
  PENDING: 'PENDING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
});

const REPORT_STATUS = Object.freeze({
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  RESOLVED: 'RESOLVED',
  REJECTED: 'REJECTED',
});

const REPORT_REASONS = Object.freeze({
  FRAUD: 'Có dấu hiệu lừa đảo',
  WRONG_INFO: 'Thông tin sai sự thật',
  ALREADY_SOLD: 'Xe đã bán nhưng vẫn đăng',
  DUPLICATE: 'Tin đăng trùng lặp',
  SPAM: 'Rao vặt, quảng cáo không liên quan',
  OFFENSIVE: 'Nội dung phản cảm',
  OTHER: 'Lý do khác',
});

const USER_STATUS = Object.freeze({ ACTIVE: 'ACTIVE', LOCKED: 'LOCKED' });

const ROLES = Object.freeze({ ADMIN: 'ADMIN', STAFF: 'STAFF', SELLER: 'SELLER', CUSTOMER: 'CUSTOMER' });

/**
 * Mô hình MỘT người bán: chỉ tài khoản showroom TUAN ANH 88 (vai trò mã SELLER) được bán xe.
 * Khách hàng không bao giờ trở thành người bán; không có môi giới, không đăng tin hộ, không ký gửi.
 * Chặn ba lớp: API (quyền), dịch vụ (kiểm tra vai trò showroom), cơ sở dữ liệu (chỉ mục duy nhất + trigger).
 */
const SHOWROOM = Object.freeze({ ROLE: 'SELLER', NAME: 'TUAN ANH 88' });

/** Các quyền bán xe chỉ được gắn cho vai trò showroom, không vai trò nào khác (kể cả Admin) */
const SHOWROOM_ONLY_PERMISSIONS = Object.freeze(['car.create', 'car.manage_own', 'appointment.handle', 'transaction.create']);

/** Phạm vi bán: chỉ Hà Nội (nhận diện tỉnh bằng mã Slug để không phụ thuộc số thứ tự) */
const SERVICE_AREA = Object.freeze({ PROVINCE_SLUG: 'ha-noi', PROVINCE_NAME: 'Hà Nội' });

const PERMISSIONS = Object.freeze({
  FAVORITE_USE: 'favorite.use',
  APPOINTMENT_BOOK: 'appointment.book',
  MESSAGE_USE: 'message.use',
  REVIEW_WRITE: 'review.write',
  REPORT_WRITE: 'report.write',
  CAR_CREATE: 'car.create',
  CAR_MANAGE_OWN: 'car.manage_own',
  APPOINTMENT_HANDLE: 'appointment.handle',
  TRANSACTION_CREATE: 'transaction.create',
  ADMIN_ACCESS: 'admin.access',
  DASHBOARD_VIEW: 'dashboard.view',
  CAR_MODERATE: 'car.moderate',
  CAR_MANAGE_ALL: 'car.manage_all',
  CATEGORY_MANAGE: 'category.manage',
  USER_VIEW: 'user.view',
  USER_MANAGE: 'user.manage',
  ROLE_ASSIGN: 'role.assign',
  REPORT_VIEW: 'report.view',
  REPORT_PROCESS: 'report.process',
  REVIEW_MODERATE: 'review.moderate',
  TRANSACTION_VIEW: 'transaction.view',
  TRANSACTION_MANAGE: 'transaction.manage',
  LOG_VIEW: 'log.view',
  SYSTEM_BACKUP: 'system.backup',
});

/** Thời lượng mặc định một buổi xem xe (phút) dùng khi kiểm tra trùng khung giờ */
const APPOINTMENT_DURATION_MINUTES = 60;
const APPOINTMENT_MAX_DAYS_AHEAD = 60;

module.exports = {
  CAR_STATUS,
  APPOINTMENT_STATUS,
  TRANSACTION_STATUS,
  REPORT_STATUS,
  REPORT_REASONS,
  USER_STATUS,
  ROLES,
  SHOWROOM,
  SHOWROOM_ONLY_PERMISSIONS,
  SERVICE_AREA,
  PERMISSIONS,
  APPOINTMENT_DURATION_MINUTES,
  APPOINTMENT_MAX_DAYS_AHEAD,
};
