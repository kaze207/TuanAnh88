'use strict';
/**
 * Showroom TUAN ANH 88 — người bán duy nhất của website, chỉ bán tại Hà Nội.
 * - Tài khoản showroom là tài khoản DUY NHẤT giữ vai trò mã SELLER (cơ sở dữ liệu có chỉ mục duy nhất bảo đảm).
 * - Mọi xe phải thuộc tài khoản showroom và nằm ở Hà Nội (cơ sở dữ liệu có trigger bảo đảm).
 * Mô-đun này gom các phép kiểm tra đó về một chỗ để các dịch vụ khác dùng chung.
 */
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { SHOWROOM, SERVICE_AREA } = require('../config/constants');

const CACHE_MS = 60 * 1000;
let cache = { at: 0, showroomId: null, provinceId: null };

function invalidate() {
  cache = { at: 0, showroomId: null, provinceId: null };
}

async function load() {
  if (cache.at && Date.now() - cache.at < CACHE_MS) return cache;
  const result = await db.query(
    `SELECT TOP (1) ur.UserId AS id
     FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.RoleId = ur.RoleId
     WHERE r.Code = @role ORDER BY ur.UserId;
     SELECT TOP (1) ProvinceId AS id FROM dbo.Provinces WHERE Slug = @slug;`,
    { role: SHOWROOM.ROLE, slug: SERVICE_AREA.PROVINCE_SLUG }
  );
  const showroom = result.recordsets[0][0];
  const province = result.recordsets[1][0];
  cache = { at: Date.now(), showroomId: showroom ? showroom.id : null, provinceId: province ? province.id : null };
  return cache;
}

/** Mã tài khoản showroom. Chưa có thì báo lỗi rõ ràng để người cài đặt biết cần nạp lại dữ liệu. */
async function showroomId() {
  const { showroomId: id } = await load();
  if (!id) {
    throw new ApiError(503, 'Chưa có tài khoản showroom TUAN ANH 88 trong cơ sở dữ liệu. Hãy chạy "npm run db:setup" hoặc tệp database/08_nang_cap_showroom_ha_noi.sql.', 'SHOWROOM_MISSING');
  }
  return id;
}

/** Mã tỉnh Hà Nội trong bảng Provinces */
async function serviceProvinceId() {
  const { provinceId } = await load();
  if (!provinceId) {
    throw new ApiError(503, 'Thiếu dữ liệu Hà Nội trong bảng Provinces. Hãy chạy lại "npm run db:setup".', 'SERVICE_AREA_MISSING');
  }
  return provinceId;
}

function isShowroom(user) {
  return Boolean(user && Array.isArray(user.roles) && user.roles.includes(SHOWROOM.ROLE));
}

function assertShowroom(user) {
  if (!isShowroom(user)) {
    throw ApiError.forbidden(`Chỉ showroom ${SHOWROOM.NAME} được đăng bán xe trên website này. Khách hàng không đăng tin, không ký gửi qua trung gian.`);
  }
}

/** Tỉnh gửi lên (nếu có) phải là Hà Nội; trả về mã tỉnh Hà Nội để lưu */
async function resolveServiceProvince(provinceId) {
  const hanoiId = await serviceProvinceId();
  if (provinceId && Number(provinceId) !== hanoiId) {
    throw ApiError.badRequest(`${SHOWROOM.NAME} chỉ bán xe tại ${SERVICE_AREA.PROVINCE_NAME}`);
  }
  return hanoiId;
}

/**
 * Điều kiện SQL "xe được phép hiển thị công khai": xe thuộc tài khoản showroom và nằm ở Hà Nội.
 * Chỉ ghép hằng số do mã nguồn định nghĩa (không có dữ liệu người dùng) nên không có nguy cơ chèn mã SQL.
 * Lớp lọc này giúp dữ liệu cũ (xe của tài khoản khác hoặc tỉnh khác) không bao giờ lộ ra ngoài.
 */
function publicCarScope(alias = 'c') {
  if (!/^[a-z]\w*$/i.test(alias)) throw new Error('Bí danh bảng không hợp lệ');
  return `EXISTS (SELECT 1 FROM dbo.Provinces scope_p WHERE scope_p.ProvinceId = ${alias}.ProvinceId AND scope_p.Slug = '${SERVICE_AREA.PROVINCE_SLUG}')
    AND EXISTS (SELECT 1 FROM dbo.UserRoles scope_ur JOIN dbo.Roles scope_r ON scope_r.RoleId = scope_ur.RoleId
                WHERE scope_ur.UserId = ${alias}.SellerId AND scope_r.Code = '${SHOWROOM.ROLE}')`;
}

module.exports = {
  showroomId, serviceProvinceId, resolveServiceProvince, isShowroom, assertShowroom, publicCarScope, invalidate,
};
