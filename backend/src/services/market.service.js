'use strict';
/** Phân tích thị trường từ dữ liệu xe của showroom TUAN ANH 88 tại Hà Nội (xe đang bán và đã bán) */
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const showroom = require('./showroom.service');

const PRICE_BUCKETS = [
  { label: 'Dưới 300 triệu', min: 0, max: 300e6 },
  { label: '300 - 500 triệu', min: 300e6, max: 500e6 },
  { label: '500 - 700 triệu', min: 500e6, max: 700e6 },
  { label: '700 triệu - 1 tỷ', min: 700e6, max: 1e9 },
  { label: '1 - 1,5 tỷ', min: 1e9, max: 1.5e9 },
  { label: 'Trên 1,5 tỷ', min: 1.5e9, max: null },
];

async function stats() {
  const bucketSql = PRICE_BUCKETS.map((b, i) => `SUM(CASE WHEN c.Price >= @b${i}min${b.max ? ` AND c.Price < @b${i}max` : ''} THEN 1 ELSE 0 END) AS bucket${i}`).join(',\n       ');
  const params = {};
  PRICE_BUCKETS.forEach((b, i) => {
    params[`b${i}min`] = { type: db.sql.Decimal(18, 2), value: b.min };
    if (b.max) params[`b${i}max`] = { type: db.sql.Decimal(18, 2), value: b.max };
  });
  const scope = showroom.publicCarScope('c');
  const base = `FROM dbo.Cars c WHERE c.Status IN ('APPROVED', 'SOLD') AND ${scope}`;
  const result = await db.query(
    `SELECT COUNT(*) AS totalListings, AVG(c.Price) AS avgPrice, AVG(CAST(c.Mileage AS BIGINT)) AS avgMileage,
            AVG(CAST(c.ManufactureYear AS INT)) AS avgYear,
       ${bucketSql}
     ${base};

     SELECT TOP (10) b.Name AS name, COUNT(*) AS total, AVG(c.Price) AS avgPrice, MIN(c.Price) AS minPrice, MAX(c.Price) AS maxPrice
     FROM dbo.Cars c JOIN dbo.Models m ON m.ModelId = c.ModelId JOIN dbo.Brands b ON b.BrandId = m.BrandId
     WHERE c.Status IN ('APPROVED', 'SOLD') AND ${scope} GROUP BY b.Name ORDER BY total DESC, avgPrice DESC;

     SELECT c.ManufactureYear AS year, COUNT(*) AS total, AVG(c.Price) AS avgPrice, AVG(CAST(c.Mileage AS BIGINT)) AS avgMileage
     ${base} AND c.ManufactureYear >= YEAR(SYSUTCDATETIME()) - 15
     GROUP BY c.ManufactureYear ORDER BY c.ManufactureYear;

     SELECT bt.Name AS name, COUNT(*) AS total, AVG(c.Price) AS avgPrice
     FROM dbo.Cars c JOIN dbo.BodyTypes bt ON bt.BodyTypeId = c.BodyTypeId
     WHERE c.Status IN ('APPROVED', 'SOLD') AND ${scope} GROUP BY bt.Name ORDER BY total DESC;

     SELECT ft.Name AS name, COUNT(*) AS total, AVG(c.Price) AS avgPrice
     FROM dbo.Cars c JOIN dbo.FuelTypes ft ON ft.FuelTypeId = c.FuelTypeId
     WHERE c.Status IN ('APPROVED', 'SOLD') AND ${scope} GROUP BY ft.Name ORDER BY total DESC;

     SELECT TOP (10) COALESCE(d.Name, N'Chưa ghi khu vực') AS name, COUNT(*) AS total, AVG(c.Price) AS avgPrice
     FROM dbo.Cars c LEFT JOIN dbo.Districts d ON d.DistrictId = c.DistrictId
     WHERE c.Status IN ('APPROVED', 'SOLD') AND ${scope} GROUP BY d.Name ORDER BY total DESC;`,
    params
  );
  const rs = result.recordsets;
  const s = rs[0][0];
  const n = (v) => (v === null || v === undefined ? null : Math.round(Number(v)));
  return {
    summary: { totalListings: s.totalListings, avgPrice: n(s.avgPrice), avgMileage: n(s.avgMileage), avgYear: n(s.avgYear) },
    priceBuckets: PRICE_BUCKETS.map((b, i) => ({ label: b.label, total: s[`bucket${i}`] || 0 })),
    byBrand: rs[1].map((r) => ({ ...r, avgPrice: n(r.avgPrice), minPrice: n(r.minPrice), maxPrice: n(r.maxPrice) })),
    byYear: rs[2].map((r) => ({ ...r, avgPrice: n(r.avgPrice), avgMileage: n(r.avgMileage) })),
    byBodyType: rs[3].map((r) => ({ ...r, avgPrice: n(r.avgPrice) })),
    byFuel: rs[4].map((r) => ({ ...r, avgPrice: n(r.avgPrice) })),
    // Phạm vi bán chỉ Hà Nội nên thống kê theo khu vực trong Hà Nội
    byDistrict: rs[5].map((r) => ({ ...r, avgPrice: n(r.avgPrice) })),
  };
}

/** Giá tham khảo: các xe cùng dòng, năm sản xuất chênh tối đa 1 năm */
async function estimate({ modelId, year }) {
  if (!modelId || !year) throw ApiError.badRequest('Cần chọn dòng xe và năm sản xuất');
  const result = await db.query(
    `SELECT COUNT(*) AS sampleSize, AVG(c.Price) AS avgPrice, MIN(c.Price) AS minPrice, MAX(c.Price) AS maxPrice,
            AVG(CAST(c.Mileage AS BIGINT)) AS avgMileage
     FROM dbo.Cars c
     WHERE c.ModelId = @modelId AND c.ManufactureYear BETWEEN @year - 1 AND @year + 1 AND c.Status IN ('APPROVED', 'SOLD')
       AND ${showroom.publicCarScope('c')};
     SELECT m.Name AS modelName, b.Name AS brandName FROM dbo.Models m JOIN dbo.Brands b ON b.BrandId = m.BrandId WHERE m.ModelId = @modelId;`,
    { modelId, year }
  );
  const r = result.recordsets[0][0];
  const model = result.recordsets[1][0];
  if (!model) throw ApiError.notFound('Không tìm thấy dòng xe');
  const n = (v) => (v === null ? null : Math.round(Number(v)));
  return {
    model: `${model.brandName} ${model.modelName}`,
    year,
    sampleSize: r.sampleSize,
    avgPrice: n(r.avgPrice),
    minPrice: n(r.minPrice),
    maxPrice: n(r.maxPrice),
    avgMileage: n(r.avgMileage),
  };
}

module.exports = { stats, estimate, PRICE_BUCKETS };
