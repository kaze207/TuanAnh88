'use strict';
/** Danh mục dùng cho bộ lọc và biểu mẫu (có bộ nhớ đệm 5 phút, tự xóa khi Admin sửa danh mục).
 *  Phạm vi bán chỉ có Hà Nội: danh sách tỉnh chỉ trả Hà Nội, kèm danh sách khu vực của Hà Nội. */
const db = require('../config/database');
const showroom = require('./showroom.service');
const { SERVICE_AREA } = require('../config/constants');

const CACHE_MS = 5 * 60 * 1000;
let cache = { at: 0, data: null };

function invalidate() {
  cache = { at: 0, data: null };
}

async function getAll() {
  if (cache.data && Date.now() - cache.at < CACHE_MS) return cache.data;
  const result = await db.query(`
    SELECT BrandId AS id, Name AS name, Slug AS slug, Country AS country,
           (SELECT COUNT(*) FROM dbo.Cars c JOIN dbo.Models m ON m.ModelId = c.ModelId
             WHERE m.BrandId = b.BrandId AND c.Status = 'APPROVED' AND ${showroom.publicCarScope('c')}) AS carCount
    FROM dbo.Brands b WHERE IsActive = 1 ORDER BY SortOrder, Name;
    SELECT m.ModelId AS id, m.BrandId AS brandId, m.Name AS name
    FROM dbo.Models m JOIN dbo.Brands b ON b.BrandId = m.BrandId
    WHERE m.IsActive = 1 AND b.IsActive = 1 ORDER BY m.Name;
    SELECT BodyTypeId AS id, Code AS code, Name AS name FROM dbo.BodyTypes WHERE IsActive = 1 ORDER BY SortOrder, Name;
    SELECT FuelTypeId AS id, Code AS code, Name AS name FROM dbo.FuelTypes WHERE IsActive = 1 ORDER BY SortOrder, Name;
    SELECT TransmissionId AS id, Code AS code, Name AS name FROM dbo.Transmissions WHERE IsActive = 1 ORDER BY SortOrder, Name;
    SELECT FeatureId AS id, Name AS name, GroupName AS groupName FROM dbo.Features WHERE IsActive = 1 ORDER BY GroupName, SortOrder, Name;
    SELECT ProvinceId AS id, Name AS name, Slug AS slug, Region AS region, Latitude AS lat, Longitude AS lng
    FROM dbo.Provinces WHERE Slug = @slug ORDER BY SortOrder, Name;
    SELECT d.DistrictId AS id, d.Name AS name, d.Latitude AS lat, d.Longitude AS lng,
           (SELECT COUNT(*) FROM dbo.Cars c WHERE c.DistrictId = d.DistrictId AND c.Status = 'APPROVED' AND ${showroom.publicCarScope('c')}) AS carCount
    FROM dbo.Districts d JOIN dbo.Provinces p ON p.ProvinceId = d.ProvinceId
    WHERE p.Slug = @slug ORDER BY d.Name;
  `, { slug: SERVICE_AREA.PROVINCE_SLUG });
  const [brands, models, bodyTypes, fuelTypes, transmissions, features, provinces, districts] = result.recordsets;
  const coord = (v) => (v === null || v === undefined ? null : Number(v));
  const hanoi = provinces[0] || null;
  const data = {
    brands,
    models,
    bodyTypes,
    fuelTypes,
    transmissions,
    features,
    provinces: provinces.map((p) => ({ ...p, lat: coord(p.lat), lng: coord(p.lng) })),
    // Khu vực của Hà Nội (tên quận, huyện cũ quen gọi) dùng cho bộ lọc, biểu mẫu và bản đồ
    districts: districts.map((d) => ({ ...d, lat: coord(d.lat), lng: coord(d.lng) })),
    serviceArea: hanoi ? { provinceId: hanoi.id, name: hanoi.name, lat: coord(hanoi.lat), lng: coord(hanoi.lng) } : null,
  };
  cache = { at: Date.now(), data };
  return data;
}

async function districtsOf(provinceId) {
  const result = await db.query(
    `SELECT d.DistrictId AS id, d.Name AS name FROM dbo.Districts d JOIN dbo.Provinces p ON p.ProvinceId = d.ProvinceId
     WHERE d.ProvinceId = @provinceId AND p.Slug = @slug ORDER BY d.Name`,
    { provinceId, slug: SERVICE_AREA.PROVINCE_SLUG }
  );
  return result.recordset;
}

async function wardsOf(districtId) {
  const result = await db.query(
    'SELECT WardId AS id, Name AS name FROM dbo.Wards WHERE DistrictId = @districtId ORDER BY Name',
    { districtId }
  );
  return result.recordset;
}

module.exports = { getAll, districtsOf, wardsOf, invalidate };
