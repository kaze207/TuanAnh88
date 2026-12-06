'use strict';
const { Joi, password, phone } = require('./joi');

const email = () => Joi.string().trim().lowercase().email({ tlds: { allow: false } }).max(255).label('Email');

const register = Joi.object({
  fullName: Joi.string().trim().min(2).max(100).required().label('Họ tên'),
  email: email().required(),
  phone: phone().allow('', null).label('Số điện thoại'),
  password: password().required().label('Mật khẩu'),
  confirmPassword: Joi.any().valid(Joi.ref('password')).required().label('Xác nhận mật khẩu')
    .messages({ 'any.only': 'Xác nhận mật khẩu không khớp' }),
  acceptTerms: Joi.boolean().valid(true).required().label('Điều khoản sử dụng')
    .messages({ 'any.only': 'Bạn cần đồng ý điều khoản sử dụng', 'any.required': 'Bạn cần đồng ý điều khoản sử dụng' }),
});

const login = Joi.object({
  email: email().required(),
  password: Joi.string().max(72).required().label('Mật khẩu'),
});

const changePassword = Joi.object({
  currentPassword: Joi.string().max(72).required().label('Mật khẩu hiện tại'),
  newPassword: password().required().label('Mật khẩu mới'),
  confirmPassword: Joi.any().valid(Joi.ref('newPassword')).required().label('Xác nhận mật khẩu')
    .messages({ 'any.only': 'Xác nhận mật khẩu không khớp' }),
});

const forgotPassword = Joi.object({ email: email().required() });

const resetPassword = Joi.object({
  token: Joi.string().hex().length(64).required().label('Mã đặt lại')
    .messages({ 'string.hex': 'Liên kết đặt lại mật khẩu không hợp lệ', 'string.length': 'Liên kết đặt lại mật khẩu không hợp lệ' }),
  newPassword: password().required().label('Mật khẩu mới'),
  confirmPassword: Joi.any().valid(Joi.ref('newPassword')).required().label('Xác nhận mật khẩu')
    .messages({ 'any.only': 'Xác nhận mật khẩu không khớp' }),
});

module.exports = { register, login, changePassword, forgotPassword, resetPassword };
