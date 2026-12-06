'use strict';
const { Joi, id, text } = require('./joi');

const maxYear = () => new Date().getFullYear() + 1;

const carFields = {
  title: text(200).min(10).allow('', null).label('Tiêu đề'),
  modelId: id().required().label('Dòng xe'),
  bodyTypeId: id().required().label('Kiểu dáng'),
  fuelTypeId: id().required().label('Nhiên liệu'),
  transmissionId: id().required().label('Hộp số'),
  version: text(100).allow('', null).label('Phiên bản'),
  manufactureYear: Joi.number().integer().min(1950).max(maxYear()).required().label('Năm sản xuất'),
  mileage: Joi.number().integer().min(0).max(2000000).required().label('Số km đã đi'),
  price: Joi.number().integer().min(1000000).max(100000000000).required().label('Giá bán'),
  isNegotiable: Joi.boolean().default(true).label('Thương lượng'),
  exteriorColor: text(50).allow('', null).label('Màu ngoại thất'),
  interiorColor: text(50).allow('', null).label('Màu nội thất'),
  seats: Joi.number().integer().min(2).max(50).allow(null, '').label('Số chỗ ngồi'),
  doors: Joi.number().integer().min(2).max(6).allow(null, '').label('Số cửa'),
  engineCapacity: Joi.number().min(0).max(10).precision(1).allow(null, '').label('Dung tích động cơ'),
  origin: Joi.string().valid('DOMESTIC', 'IMPORTED').default('DOMESTIC').label('Xuất xứ'),
  ownerCount: Joi.number().integer().min(1).max(20).allow(null, '').label('Số đời chủ'),
  description: text(5000).allow('', null).label('Mô tả'),
  // Chỉ bán tại Hà Nội: tỉnh có thể bỏ trống (máy chủ tự điền Hà Nội), gửi tỉnh khác sẽ bị từ chối
  provinceId: id().allow(null, '').label('Tỉnh, thành phố'),
  districtId: id().required().label('Khu vực ở Hà Nội'),
  wardId: id().allow(null, '').label('Phường, xã'),
  addressLine: text(255).allow('', null).label('Địa chỉ xem xe'),
  featureIds: Joi.array().items(id()).unique().max(40).default([]).label('Tiện nghi'),
};

const createCar = Joi.object({
  ...carFields,
  saveAsDraft: Joi.boolean().default(false),
});

const updateCar = Joi.object({
  ...carFields,
  submitForReview: Joi.boolean().default(true),
});

const searchCars = Joi.object({
  q: text(100).allow(''),
  brandId: id(),
  modelId: id(),
  bodyTypeId: id(),
  fuelTypeId: id(),
  transmissionId: id(),
  provinceId: id(),
  districtId: id(),
  origin: Joi.string().valid('DOMESTIC', 'IMPORTED'),
  priceMin: Joi.number().integer().min(0),
  priceMax: Joi.number().integer().min(0),
  yearMin: Joi.number().integer().min(1950).max(2100),
  yearMax: Joi.number().integer().min(1950).max(2100),
  mileageMax: Joi.number().integer().min(0),
  sellerId: id(),
  excludeId: id(),
  sort: Joi.string().valid('newest', 'price_asc', 'price_desc', 'year_desc', 'mileage_asc', 'popular').default('newest'),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(12),
});

const myCars = Joi.object({
  status: Joi.string().valid('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SOLD'),
  q: text(100).allow(''),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(10),
});

const compare = Joi.object({
  ids: Joi.string().pattern(/^\d+(,\d+){0,2}$/).required().label('Danh sách xe'),
});

const markSold = Joi.object({
  mode: Joi.string().valid('OUTSIDE', 'BUYER').required().label('Cách bán'),
  buyerId: id().when('mode', { is: 'BUYER', then: Joi.required(), otherwise: Joi.forbidden() }).label('Người mua'),
  agreedPrice: Joi.number().integer().min(1000000).max(100000000000)
    .when('mode', { is: 'BUYER', then: Joi.required(), otherwise: Joi.forbidden() }).label('Giá chốt'),
  appointmentId: id().allow(null).label('Lịch hẹn'),
  note: text(500).allow('', null).label('Ghi chú'),
});

const imageOrder = Joi.object({
  imageIds: Joi.array().items(id()).unique().min(1).max(30).required().label('Thứ tự ảnh'),
});

module.exports = { createCar, updateCar, searchCars, myCars, compare, markSold, imageOrder };
