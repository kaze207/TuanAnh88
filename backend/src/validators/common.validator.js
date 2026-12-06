'use strict';
const { Joi, id, text, phone } = require('./joi');

const idParam = Joi.object({ id: id().required().label('Mã') });
const carIdParam = Joi.object({ carId: id().required().label('Mã xe') });
const paging = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});
const reason = (min = 0) => Joi.object({
  reason: (min > 0 ? text(500).min(min).required() : text(500).allow('', null)).label('Lý do'),
});

const profile = Joi.object({
  fullName: Joi.string().trim().min(2).max(100).required().label('Họ tên'),
  phone: phone().allow('', null).label('Số điện thoại'),
  bio: text(500).allow('', null).label('Giới thiệu'),
  provinceId: id().allow(null, '').label('Tỉnh, thành phố'),
});

const appointmentCreate = Joi.object({
  carId: id().required().label('Xe'),
  scheduledAt: Joi.date().iso().greater('now').required().label('Thời gian hẹn'),
  note: text(500).allow('', null).label('Ghi chú'),
});

const appointmentList = Joi.object({
  role: Joi.string().valid('buyer', 'seller').default('buyer'),
  status: Joi.string().valid('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED'),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(10),
});

const conversationStart = Joi.object({
  carId: id().required().label('Xe'),
  content: text(2000).allow('', null).label('Nội dung'),
});

const messageSend = Joi.object({
  content: Joi.string().trim().min(1).max(2000).required().label('Nội dung tin nhắn'),
});

const messageList = Joi.object({
  before: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100).default(30),
});

const transactionList = Joi.object({
  role: Joi.string().valid('buyer', 'seller').default('buyer'),
  status: Joi.string().valid('PENDING', 'COMPLETED', 'CANCELLED'),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(10),
});

const reviewCreate = Joi.object({
  transactionId: id().required().label('Giao dịch'),
  rating: Joi.number().integer().min(1).max(5).required().label('Số sao'),
  comment: text(1000).allow('', null).label('Nhận xét'),
});

const reportCreate = Joi.object({
  targetType: Joi.string().valid('CAR', 'USER').required().label('Đối tượng'),
  carId: id().when('targetType', { is: 'CAR', then: Joi.required(), otherwise: Joi.forbidden() }).label('Xe'),
  reportedUserId: id().when('targetType', { is: 'USER', then: Joi.required(), otherwise: Joi.forbidden() }).label('Tài khoản'),
  reason: Joi.string().valid('FRAUD', 'WRONG_INFO', 'ALREADY_SOLD', 'DUPLICATE', 'SPAM', 'OFFENSIVE', 'OTHER').required().label('Lý do'),
  description: text(1000).allow('', null).label('Mô tả'),
});

const notificationList = Joi.object({
  unread: Joi.boolean().default(false),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(20),
});

const chatbot = Joi.object({
  message: Joi.string().trim().min(1).max(300).required().label('Câu hỏi'),
});

module.exports = {
  idParam, carIdParam, paging, reason, profile, appointmentCreate, appointmentList, conversationStart,
  messageSend, messageList, transactionList, reviewCreate, reportCreate, notificationList, chatbot,
};
