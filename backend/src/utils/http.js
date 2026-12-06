'use strict';

/** Bọc hàm xử lý bất đồng bộ để lỗi được chuyển về middleware xử lý lỗi */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/** Chuẩn hóa phân trang từ query string */
function getPaging(query, { defaultSize = 12, maxSize = 50 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.min(maxSize, Math.max(1, Number.parseInt(query.pageSize, 10) || defaultSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function pageResult(items, total, { page, pageSize }) {
  return {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

function clientInfo(req) {
  return {
    ip: (req.ip || '').slice(0, 45),
    userAgent: String(req.get('user-agent') || '').slice(0, 300),
  };
}

function toInt(value) {
  const n = Number.parseInt(value, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}

module.exports = { asyncHandler, getPaging, pageResult, clientInfo, toInt };
