'use strict';
/** Quản lý danh mục xe (hãng, dòng, kiểu dáng, nhiên liệu, hộp số, tiện nghi) */
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { slugify, buildCarSearchText } = require('../utils/text');
const catalog = require('./catalog.service');
const audit = require('./audit.service');

// Danh sách trắng: chỉ các bảng/cột này mới được thao tác (tên bảng không bao giờ lấy từ người dùng)
const TYPES = {
  brands: {
    table: 'dbo.Brands', id: 'BrandId', label: 'hãng xe',
    columns: { name: 'Name', country: 'Country', sortOrder: 'SortOrder', isActive: 'IsActive' },
    select: 'BrandId AS id, Name AS name, Slug AS slug, Country AS country, SortOrder AS sortOrder, IsActive AS isActive, (SELECT COUNT(*) FROM dbo.Models m WHERE m.BrandId = t.BrandId) AS usageCount',
    order: 'SortOrder, Name',
    usage: 'SELECT COUNT(*) AS total FROM dbo.Models WHERE BrandId = @id',
  },
  models: {
    table: 'dbo.Models', id: 'ModelId', label: 'dòng xe',
    columns: { brandId: 'BrandId', name: 'Name', isActive: 'IsActive' },
    select: 'ModelId AS id, BrandId AS brandId, (SELECT b.Name FROM dbo.Brands b WHERE b.BrandId = t.BrandId) AS brandName, Name AS name, IsActive AS isActive, (SELECT COUNT(*) FROM dbo.Cars c WHERE c.ModelId = t.ModelId) AS usageCount',
    order: 'BrandId, Name',
    usage: 'SELECT COUNT(*) AS total FROM dbo.Cars WHERE ModelId = @id',
  },
  'body-types': {
    table: 'dbo.BodyTypes', id: 'BodyTypeId', label: 'kiểu dáng',
    columns: { code: 'Code', name: 'Name', sortOrder: 'SortOrder', isActive: 'IsActive' },
    select: 'BodyTypeId AS id, Code AS code, Name AS name, SortOrder AS sortOrder, IsActive AS isActive, (SELECT COUNT(*) FROM dbo.Cars c WHERE c.BodyTypeId = t.BodyTypeId) AS usageCount',
    order: 'SortOrder, Name',
    usage: 'SELECT COUNT(*) AS total FROM dbo.Cars WHERE BodyTypeId = @id',
  },
  'fuel-types': {
    table: 'dbo.FuelTypes', id: 'FuelTypeId', label: 'nhiên liệu',
    columns: { code: 'Code', name: 'Name', sortOrder: 'SortOrder', isActive: 'IsActive' },
    select: 'FuelTypeId AS id, Code AS code, Name AS name, SortOrder AS sortOrder, IsActive AS isActive, (SELECT COUNT(*) FROM dbo.Cars c WHERE c.FuelTypeId = t.FuelTypeId) AS usageCount',
    order: 'SortOrder, Name',
    usage: 'SELECT COUNT(*) AS total FROM dbo.Cars WHERE FuelTypeId = @id',
  },
  transmissions: {
    table: 'dbo.Transmissions', id: 'TransmissionId', label: 'hộp số',
    columns: { code: 'Code', name: 'Name', sortOrder: 'SortOrder', isActive: 'IsActive' },
    select: 'TransmissionId AS id, Code AS code, Name AS name, SortOrder AS sortOrder, IsActive AS isActive, (SELECT COUNT(*) FROM dbo.Cars c WHERE c.TransmissionId = t.TransmissionId) AS usageCount',
    order: 'SortOrder, Name',
    usage: 'SELECT COUNT(*) AS total FROM dbo.Cars WHERE TransmissionId = @id',
  },
  features: {
    table: 'dbo.Features', id: 'FeatureId', label: 'tiện nghi',
    columns: { name: 'Name', groupName: 'GroupName', sortOrder: 'SortOrder', isActive: 'IsActive' },
    select: 'FeatureId AS id, Name AS name, GroupName AS groupName, SortOrder AS sortOrder, IsActive AS isActive, (SELECT COUNT(*) FROM dbo.CarFeatures cf WHERE cf.FeatureId = t.FeatureId) AS usageCount',
    order: 'GroupName, SortOrder, Name',
    usage: 'SELECT COUNT(*) AS total FROM dbo.CarFeatures WHERE FeatureId = @id',
  },
};

function getType(type) {
  const t = TYPES[type];
  if (!t) throw ApiError.notFound('Loại danh mục không tồn tại');
  return t;
}

async function list(type) {
  const t = getType(type);
  const result = await db.query(`SELECT ${t.select} FROM ${t.table} t ORDER BY ${t.order}`);
  return result.recordset;
}

function toParams(t, data) {
  const params = {};
  const cols = [];
  for (const [key, column] of Object.entries(t.columns)) {
    if (data[key] !== undefined) {
      params[key] = data[key] === '' ? null : data[key];
      cols.push({ key, column });
    }
  }
  return { params, cols };
}

/** Đổi tên hãng/dòng xe thì tính lại chuỗi tìm kiếm của các tin liên quan */
async function refreshSearchText(where, params) {
  const result = await db.query(
    `SELECT c.CarId AS id, c.Title AS title, c.Version AS version, c.ManufactureYear AS year, c.ExteriorColor AS color,
            b.Name AS brandName, m.Name AS modelName, d.Name AS districtName, p.Name AS provinceName
     FROM dbo.Cars c JOIN dbo.Models m ON m.ModelId = c.ModelId JOIN dbo.Brands b ON b.BrandId = m.BrandId
     JOIN dbo.Provinces p ON p.ProvinceId = c.ProvinceId
     LEFT JOIN dbo.Districts d ON d.DistrictId = c.DistrictId WHERE ${where}`,
    params
  );
  for (const car of result.recordset) {
    await db.query('UPDATE dbo.Cars SET SearchText = @searchText WHERE CarId = @id', { id: car.id, searchText: buildCarSearchText(car) });
  }
}

async function create(type, data, admin, client) {
  const t = getType(type);
  const { params, cols } = toParams(t, data);
  if (type === 'brands') {
    params.slug = slugify(data.name);
    cols.push({ key: 'slug', column: 'Slug' });
  }
  if (type === 'models') {
    const brand = await db.query('SELECT COUNT(*) AS ok FROM dbo.Brands WHERE BrandId = @brandId', { brandId: data.brandId });
    if (!brand.recordset[0].ok) throw ApiError.badRequest('Hãng xe không tồn tại');
  }
  const result = await db.query(
    `INSERT INTO ${t.table} (${cols.map((c) => c.column).join(', ')})
     OUTPUT INSERTED.${t.id} AS id
     VALUES (${cols.map((c) => `@${c.key}`).join(', ')})`,
    params
  );
  catalog.invalidate();
  const id = result.recordset[0].id;
  await audit.log({ userId: admin.id, action: 'CATEGORY_CREATE', entityType: type, entityId: id, details: data, ip: client.ip, userAgent: client.userAgent });
  return { id };
}

async function update(type, id, data, admin, client) {
  const t = getType(type);
  const { params, cols } = toParams(t, data);
  if (type === 'brands' && data.name) {
    params.slug = slugify(data.name);
    cols.push({ key: 'slug', column: 'Slug' });
  }
  params.id = id;
  const result = await db.query(
    `UPDATE ${t.table} SET ${cols.map((c) => `${c.column} = @${c.key}`).join(', ')} WHERE ${t.id} = @id`,
    params
  );
  if (result.rowsAffected[0] !== 1) throw ApiError.notFound(`Không tìm thấy ${t.label}`);
  if (type === 'brands') await refreshSearchText('m.BrandId = @id', { id });
  if (type === 'models') await refreshSearchText('c.ModelId = @id', { id });
  catalog.invalidate();
  await audit.log({ userId: admin.id, action: 'CATEGORY_UPDATE', entityType: type, entityId: id, details: data, ip: client.ip, userAgent: client.userAgent });
  return { id };
}

async function remove(type, id, admin, client) {
  const t = getType(type);
  const usage = await db.query(t.usage, { id });
  if (usage.recordset[0].total > 0) {
    throw ApiError.conflict(`Không thể xóa ${t.label} đang được sử dụng. Hãy chuyển sang "Ngừng sử dụng".`, 'IN_USE');
  }
  const result = await db.query(`DELETE FROM ${t.table} WHERE ${t.id} = @id`, { id });
  if (result.rowsAffected[0] !== 1) throw ApiError.notFound(`Không tìm thấy ${t.label}`);
  catalog.invalidate();
  await audit.log({ userId: admin.id, action: 'CATEGORY_DELETE', entityType: type, entityId: id, ip: client.ip, userAgent: client.userAgent });
}

module.exports = { list, create, update, remove, TYPES };
