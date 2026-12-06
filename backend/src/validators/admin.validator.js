'use strict';
const { Joi, id, text } = require('./joi');

const carQueue = Joi.object({
  status: Joi.string().valid('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SOLD').allow(''),
  q: text(100).allow(''),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const moderateReason = Joi.object({
  reason: text(500).min(5).required().label('Lý do'),
});

const userList = Joi.object({
  q: text(100).allow(''),
  status: Joi.string().valid('ACTIVE', 'LOCKED').allow(''),
  role: Joi.string().valid('ADMIN', 'STAFF', 'SELLER', 'CUSTOMER').allow(''),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const lockUser = Joi.object({
  reason: text(255).min(5).required().label('Lý do khóa'),
});

const assignRoles = Joi.object({
  roles: Joi.array().items(Joi.string().valid('ADMIN', 'STAFF', 'SELLER', 'CUSTOMER')).unique().min(1).max(4).required().label('Vai trò'),
});

const rolePermissions = Joi.object({
  permissionIds: Joi.array().items(id()).unique().max(200).required().label('Danh sách quyền'),
});

const reportList = Joi.object({
  status: Joi.string().valid('PENDING', 'PROCESSING', 'RESOLVED', 'REJECTED').allow(''),
  targetType: Joi.string().valid('CAR', 'USER').allow(''),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const processReport = Joi.object({
  status: Joi.string().valid('PROCESSING', 'RESOLVED', 'REJECTED').required().label('Trạng thái'),
  note: text(500).allow('', null).label('Ghi chú xử lý'),
  action: Joi.string().valid('NONE', 'HIDE_CAR', 'LOCK_USER').default('NONE').label('Biện pháp'),
});

const transactionList = Joi.object({
  status: Joi.string().valid('PENDING', 'COMPLETED', 'CANCELLED').allow(''),
  q: text(100).allow(''),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const reviewList = Joi.object({
  hidden: Joi.string().valid('all', 'visible', 'hidden').default('all'),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(20),
});

const logList = Joi.object({
  action: Joi.string().trim().max(60).pattern(/^[A-Z_]+$/).allow(''),
  userId: id(),
  from: Joi.date().iso(),
  to: Joi.date().iso(),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(100).default(30),
});

const categoryType = Joi.object({
  type: Joi.string().valid('brands', 'models', 'body-types', 'fuel-types', 'transmissions', 'features').required(),
});

const categoryBody = {
  brands: Joi.object({
    name: text(100).min(1).required().label('Tên hãng'),
    country: text(60).allow('', null).label('Quốc gia'),
    sortOrder: Joi.number().integer().min(0).max(10000).default(0),
    isActive: Joi.boolean().default(true),
  }),
  models: Joi.object({
    brandId: id().required().label('Hãng xe'),
    name: text(100).min(1).required().label('Tên dòng xe'),
    isActive: Joi.boolean().default(true),
  }),
  'body-types': Joi.object({
    code: Joi.string().trim().uppercase().pattern(/^[A-Z_]{2,30}$/).required().label('Mã'),
    name: text(60).min(1).required().label('Tên kiểu dáng'),
    sortOrder: Joi.number().integer().min(0).max(10000).default(0),
    isActive: Joi.boolean().default(true),
  }),
  'fuel-types': Joi.object({
    code: Joi.string().trim().uppercase().pattern(/^[A-Z_]{2,30}$/).required().label('Mã'),
    name: text(60).min(1).required().label('Tên nhiên liệu'),
    sortOrder: Joi.number().integer().min(0).max(10000).default(0),
    isActive: Joi.boolean().default(true),
  }),
  transmissions: Joi.object({
    code: Joi.string().trim().uppercase().pattern(/^[A-Z_]{2,30}$/).required().label('Mã'),
    name: text(60).min(1).required().label('Tên hộp số'),
    sortOrder: Joi.number().integer().min(0).max(10000).default(0),
    isActive: Joi.boolean().default(true),
  }),
  features: Joi.object({
    name: text(100).min(1).required().label('Tên tiện nghi'),
    groupName: text(50).min(1).required().label('Nhóm'),
    sortOrder: Joi.number().integer().min(0).max(10000).default(0),
    isActive: Joi.boolean().default(true),
  }),
};

module.exports = {
  carQueue, moderateReason, userList, lockUser, assignRoles, rolePermissions, reportList, processReport,
  transactionList, reviewList, logList, categoryType, categoryBody,
};
