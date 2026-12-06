'use strict';
const path = require('path');
const multer = require('multer');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');

function notFoundApi(req, res, next) {
  next(ApiError.notFound('Không tìm thấy địa chỉ API này'));
}

/** Đổi lỗi của SQL Server sang lỗi dễ hiểu cho người dùng */
function mapSqlError(err) {
  const number = err.number || (err.originalError && err.originalError.info && err.originalError.info.number);
  if (number === 2627 || number === 2601) {
    return ApiError.conflict('Dữ liệu đã tồn tại (bị trùng)', 'DUPLICATE');
  }
  if (number === 547) {
    return ApiError.badRequest('Dữ liệu không hợp lệ hoặc đang được dữ liệu khác sử dụng');
  }
  if (number === 1205) {
    return new ApiError(503, 'Hệ thống đang bận, vui lòng thử lại', 'DEADLOCK');
  }
  if (err.name === 'ConnectionError' || ['ESOCKET', 'ELOGIN', 'ETIMEOUT', 'EINSTLOOKUP'].includes(err.code)) {
    return new ApiError(503, 'Không kết nối được cơ sở dữ liệu. Hãy kiểm tra SQL Server và file .env', 'DB_UNAVAILABLE');
  }
  return null;
}

function errorHandler(err, req, res, next) {
  let error = err;
  if (!(error instanceof ApiError)) {
    if (error instanceof multer.MulterError) {
      const messages = {
        LIMIT_FILE_SIZE: `Mỗi ảnh tối đa ${config.upload.maxFileSizeMb} MB`,
        LIMIT_FILE_COUNT: `Tối đa ${config.upload.maxCarImages} ảnh mỗi lần`,
        LIMIT_UNEXPECTED_FILE: 'Trường tải ảnh không đúng hoặc quá nhiều ảnh',
      };
      error = ApiError.badRequest(messages[error.code] || 'Tải tệp không thành công');
    } else if (error.type === 'entity.parse.failed') {
      error = ApiError.badRequest('Dữ liệu gửi lên không đúng định dạng JSON');
    } else if (error.type === 'entity.too.large') {
      error = new ApiError(413, 'Dữ liệu gửi lên quá lớn', 'PAYLOAD_TOO_LARGE');
    } else if ((error.status || error.statusCode) >= 400 && (error.status || error.statusCode) < 500) {
      const code = error.status || error.statusCode;
      error = new ApiError(code, code === 404 ? 'Không tìm thấy tệp hoặc địa chỉ yêu cầu' : 'Yêu cầu không hợp lệ');
    } else {
      error = mapSqlError(error) || error;
    }
  }

  const status = error instanceof ApiError ? error.status : 500;
  if (status >= 500 && !config.isTest) {
    console.error(`[lỗi] ${req.method} ${req.originalUrl}`, err);
  }

  const wantsHtml = !req.originalUrl.startsWith('/api') && req.accepts(['html', 'json']) === 'html';
  if (wantsHtml && status === 403) {
    return res.status(403).sendFile(path.join(config.frontendDir, '403.html'));
  }

  const body = {
    success: false,
    error: {
      code: error.code || 'INTERNAL_ERROR',
      message: status >= 500 && !(error instanceof ApiError)
        ? 'Đã có lỗi hệ thống, vui lòng thử lại sau'
        : error.message,
    },
  };
  if (error.details) body.error.details = error.details;
  if (status >= 500 && !config.isProduction && !(error instanceof ApiError)) body.error.debug = err.message;
  return res.status(status).json(body);
}

module.exports = { notFoundApi, errorHandler, mapSqlError };
