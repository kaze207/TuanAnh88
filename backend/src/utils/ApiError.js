'use strict';

/** Lỗi nghiệp vụ có mã HTTP và thông báo tiếng Việt hiển thị được cho người dùng */
class ApiError extends Error {
  constructor(status, message, code = undefined, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Dữ liệu không hợp lệ', details) {
    return new ApiError(400, message, 'BAD_REQUEST', details);
  }

  static unauthorized(message = 'Bạn cần đăng nhập để tiếp tục') {
    return new ApiError(401, message, 'UNAUTHORIZED');
  }

  static forbidden(message = 'Bạn không có quyền thực hiện thao tác này') {
    return new ApiError(403, message, 'FORBIDDEN');
  }

  static notFound(message = 'Không tìm thấy dữ liệu') {
    return new ApiError(404, message, 'NOT_FOUND');
  }

  static conflict(message = 'Dữ liệu bị trùng hoặc xung đột', code = 'CONFLICT') {
    return new ApiError(409, message, code);
  }

  static tooMany(message = 'Bạn thao tác quá nhanh, vui lòng thử lại sau') {
    return new ApiError(429, message, 'TOO_MANY_REQUESTS');
  }
}

module.exports = ApiError;
