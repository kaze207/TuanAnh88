'use strict';
const BaseJoi = require('joi');

/** Joi với thông báo lỗi tiếng Việt */
const messages = {
  'any.required': '{{#label}} là bắt buộc',
  'any.only': '{{#label}} không hợp lệ',
  'any.invalid': '{{#label}} không hợp lệ',
  'string.base': '{{#label}} phải là chuỗi ký tự',
  'string.empty': '{{#label}} không được để trống',
  'string.min': '{{#label}} phải có ít nhất {{#limit}} ký tự',
  'string.max': '{{#label}} tối đa {{#limit}} ký tự',
  'string.email': '{{#label}} không đúng định dạng',
  'string.pattern.base': '{{#label}} không đúng định dạng',
  'string.pattern.name': '{{#label}} {{#name}}',
  'number.base': '{{#label}} phải là số',
  'number.integer': '{{#label}} phải là số nguyên',
  'number.min': '{{#label}} phải lớn hơn hoặc bằng {{#limit}}',
  'number.max': '{{#label}} phải nhỏ hơn hoặc bằng {{#limit}}',
  'number.positive': '{{#label}} phải lớn hơn 0',
  'number.precision': '{{#label}} có quá nhiều chữ số thập phân',
  'boolean.base': '{{#label}} phải là đúng hoặc sai',
  'date.base': '{{#label}} không phải ngày giờ hợp lệ',
  'date.greater': '{{#label}} phải sau thời điểm hiện tại',
  'date.less': '{{#label}} quá xa so với hiện tại',
  'array.base': '{{#label}} phải là danh sách',
  'array.max': '{{#label}} tối đa {{#limit}} phần tử',
  'array.min': '{{#label}} cần ít nhất {{#limit}} phần tử',
  'array.unique': '{{#label}} có phần tử bị trùng',
  'object.unknown': 'Trường {{#label}} không được phép',
  'any.unknown': '{{#label}} không được phép gửi kèm',
  'string.hex': '{{#label}} không hợp lệ',
  'string.length': '{{#label}} phải có đúng {{#limit}} ký tự',
  'string.uppercase': '{{#label}} phải viết hoa',
  'string.lowercase': '{{#label}} phải viết thường',
  'date.format': '{{#label}} không đúng định dạng ngày giờ',
};

const Joi = BaseJoi.defaults((schema) => schema.options({
  messages,
  errors: { wrap: { label: false } },
}));

const id = () => Joi.number().integer().min(1).max(2147483647);
const password = () => Joi.string().min(8).max(72)
  .pattern(/[A-Za-z]/, 'phải chứa ít nhất một chữ cái')
  .pattern(/\d/, 'phải chứa ít nhất một chữ số');
const phone = () => Joi.string().trim().pattern(/^(0|\+84)\d{9,10}$/);
const text = (max) => Joi.string().trim().max(max);

module.exports = { Joi, id, password, phone, text };
