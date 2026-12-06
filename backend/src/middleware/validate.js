'use strict';
const ApiError = require('../utils/ApiError');

/**
 * Kiểm tra dữ liệu đầu vào bằng Joi.
 * source: 'body' | 'query' | 'params'. Dữ liệu đã chuẩn hóa được gắn vào req.valid[source].
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[source] || {}, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });
    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message,
      }));
      return next(ApiError.badRequest(details[0].message, details));
    }
    req.valid = req.valid || {};
    req.valid[source] = value;
    return next();
  };
}

module.exports = { validate };
