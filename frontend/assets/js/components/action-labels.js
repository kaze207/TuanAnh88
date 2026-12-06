// Tên dễ hiểu cho các mã thao tác trong nhật ký
export const ACTION_LABELS = {
  REGISTER: 'Đăng ký tài khoản',
  LOGIN_SUCCESS: 'Đăng nhập',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  LOGOUT: 'Đăng xuất',
  PASSWORD_CHANGE: 'Đổi mật khẩu',
  PASSWORD_RESET_REQUEST: 'Yêu cầu đặt lại mật khẩu',
  PASSWORD_RESET: 'Đặt lại mật khẩu',
  PROFILE_UPDATE: 'Cập nhật hồ sơ',
  BECOME_SELLER: 'Bật vai trò người bán',
  CAR_CREATE: 'Đăng tin xe',
  CAR_UPDATE: 'Sửa tin xe',
  CAR_SUBMIT: 'Gửi duyệt tin',
  CAR_HIDE: 'Ẩn tin',
  CAR_UNHIDE: 'Hiện lại tin',
  CAR_SOLD: 'Đánh dấu đã bán',
  CAR_DELETE: 'Xóa tin nháp',
  CAR_APPROVE: 'Duyệt tin',
  CAR_REJECT: 'Từ chối tin',
  APPOINTMENT_CREATE: 'Đặt lịch xem xe',
  APPOINTMENT_CONFIRM: 'Xác nhận lịch hẹn',
  APPOINTMENT_REJECT: 'Từ chối lịch hẹn',
  APPOINTMENT_CANCEL: 'Hủy lịch hẹn',
  APPOINTMENT_COMPLETE: 'Hoàn thành lịch hẹn',
  TRANSACTION_CREATE: 'Tạo giao dịch',
  TRANSACTION_COMPLETE: 'Hoàn thành giao dịch',
  TRANSACTION_CANCEL: 'Hủy giao dịch',
  ADMIN_TRANSACTION_CANCEL: 'Quản trị hủy giao dịch',
  REVIEW_CREATE: 'Viết đánh giá',
  REVIEW_HIDE: 'Ẩn đánh giá',
  REVIEW_UNHIDE: 'Hiện đánh giá',
  REPORT_CREATE: 'Gửi báo cáo vi phạm',
  REPORT_PROCESS: 'Xử lý báo cáo',
  USER_LOCK: 'Khóa tài khoản',
  USER_UNLOCK: 'Mở khóa tài khoản',
  ROLE_ASSIGN: 'Gán vai trò',
  ROLE_PERMISSIONS_UPDATE: 'Cập nhật phân quyền',
  CATEGORY_CREATE: 'Thêm danh mục',
  CATEGORY_UPDATE: 'Sửa danh mục',
  CATEGORY_DELETE: 'Xóa danh mục',
  DATABASE_BACKUP: 'Sao lưu cơ sở dữ liệu',
};

export const actionLabel = (code) => ACTION_LABELS[code] || code;

export const ENTITY_LABELS = {
  Car: 'Tin xe', User: 'Tài khoản', Appointment: 'Lịch hẹn', Transaction: 'Giao dịch', Review: 'Đánh giá', Report: 'Báo cáo',
  Role: 'Vai trò', Database: 'Cơ sở dữ liệu', brands: 'Hãng xe', models: 'Dòng xe', 'body-types': 'Kiểu dáng', 'fuel-types': 'Nhiên liệu',
  transmissions: 'Hộp số', features: 'Tiện nghi',
};

export const entityLabel = (type, id) => [ENTITY_LABELS[type] || type, id].filter(Boolean).join(' số ');
