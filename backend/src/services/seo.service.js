'use strict';
/** Tối ưu tìm kiếm: sơ đồ trang (sitemap.xml) và thẻ meta cho trang chi tiết xe dựng sẵn từ máy chủ */
const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const { config } = require('../config/env');
const { slugify } = require('../utils/text');
const showroom = require('./showroom.service');
const { SHOWROOM, SERVICE_AREA } = require('../config/constants');

const escapeXml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
const escapeHtml = escapeXml;

async function sitemap() {
  const result = await db.query(
    `SELECT TOP (5000) c.CarId AS id, c.Title AS title, c.UpdatedAt AS updatedAt
     FROM dbo.Cars c JOIN dbo.Users u ON u.UserId = c.SellerId
     WHERE c.Status = 'APPROVED' AND u.Status = 'ACTIVE' AND ${showroom.publicCarScope('c')} ORDER BY c.UpdatedAt DESC`
  );
  const base = config.appUrl;
  const staticPages = ['/', '/cars.html', '/seller-profile.html', '/map.html', '/market.html', '/loan.html', '/compare.html'];
  const urls = [
    ...staticPages.map((p) => `<url><loc>${escapeXml(base + p)}</loc><changefreq>daily</changefreq></url>`),
    ...result.recordset.map((c) => `<url><loc>${escapeXml(`${base}/xe/${slugify(c.title)}-${c.id}`)}</loc><lastmod>${new Date(c.updatedAt).toISOString()}</lastmod></url>`),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

let templateCache = null;
function detailTemplate() {
  if (!templateCache || !config.isProduction) {
    templateCache = fs.readFileSync(path.join(config.frontendDir, 'car-detail.html'), 'utf8');
  }
  return templateCache;
}

/** Trả về HTML trang chi tiết xe có sẵn tiêu đề, mô tả, ảnh chia sẻ — tốt cho Google và mạng xã hội */
async function carPage(carId) {
  const html = detailTemplate();
  const result = await db.query(
    `SELECT c.CarId AS id, c.Title AS title, c.Price AS price, c.ManufactureYear AS year, c.Mileage AS mileage,
            p.Name AS provinceName, d.Name AS districtName, b.Name AS brandName,
            (SELECT TOP (1) ImageUrl FROM dbo.CarImages ci WHERE ci.CarId = c.CarId ORDER BY ci.IsPrimary DESC, ci.SortOrder) AS imageUrl
     FROM dbo.Cars c JOIN dbo.Provinces p ON p.ProvinceId = c.ProvinceId
     LEFT JOIN dbo.Districts d ON d.DistrictId = c.DistrictId
     JOIN dbo.Models m ON m.ModelId = c.ModelId JOIN dbo.Brands b ON b.BrandId = m.BrandId
     JOIN dbo.Users u ON u.UserId = c.SellerId
     WHERE c.CarId = @carId AND c.Status IN ('APPROVED', 'SOLD') AND u.Status = 'ACTIVE' AND ${showroom.publicCarScope('c')}`,
    { carId }
  );
  const car = result.recordset[0];
  if (!car) return { status: 404, html: null };
  const price = Number(car.price).toLocaleString('vi-VN');
  const place = [car.districtName, car.provinceName || SERVICE_AREA.PROVINCE_NAME].filter(Boolean).join(', ');
  const title = `${car.title} - ${price} đồng | ${SHOWROOM.NAME}`;
  const description = `Showroom ${SHOWROOM.NAME} bán trực tiếp ${car.title}, ${car.mileage.toLocaleString('vi-VN')} km, xem xe tại ${place}. Giá ${price} đồng. Không qua trung gian, đặt lịch xem xe ngay trên website.`;
  const url = `${config.appUrl}/xe/${slugify(car.title)}-${car.id}`;
  const image = car.imageUrl ? `${config.appUrl}${car.imageUrl}` : '';
  const meta = [
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    '<meta property="og:type" content="product">',
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(url)}">`,
    image ? `<meta property="og:image" content="${escapeHtml(image)}">` : '',
    `<meta name="car-id" content="${car.id}">`,
  ].filter(Boolean).join('\n    ');
  const out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace('<!--SEO_META-->', meta);
  return { status: 200, html: out };
}

module.exports = { sitemap, carPage };
