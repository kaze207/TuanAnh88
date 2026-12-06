'use strict';
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const audit = require('./audit.service');
const { deleteUploadedFile } = require('../middleware/upload');
const { SHOWROOM, SERVICE_AREA } = require('../config/constants');

async function getProfile(userId) {
  const result = await db.query(
    `SELECT u.UserId AS id, u.Email AS email, u.FullName AS fullName, u.Phone AS phone, u.AvatarUrl AS avatarUrl,
            u.Bio AS bio, u.ProvinceId AS provinceId, p.Name AS provinceName, u.CreatedAt AS createdAt, u.LastLoginAt AS lastLoginAt
     FROM dbo.Users u LEFT JOIN dbo.Provinces p ON p.ProvinceId = u.ProvinceId WHERE u.UserId = @userId;
     SELECT
       (SELECT COUNT(*) FROM dbo.Favorites WHERE UserId = @userId) AS favoriteCount,
       (SELECT COUNT(*) FROM dbo.Appointments WHERE BuyerId = @userId AND Status IN ('PENDING', 'CONFIRMED')) AS activeAppointmentCount,
       (SELECT COUNT(*) FROM dbo.Cars WHERE SellerId = @userId) AS carCount,
       (SELECT COUNT(*) FROM dbo.Transactions WHERE BuyerId = @userId AND Status = 'PENDING') AS pendingTransactionCount;`,
    { userId }
  );
  const user = result.recordsets[0][0];
  if (!user) throw ApiError.notFound('Không tìm thấy tài khoản');
  return { ...user, stats: result.recordsets[1][0] };
}

async function updateProfile(userId, { fullName, phone, bio, provinceId }, client) {
  if (phone) {
    const dup = await db.query('SELECT COUNT(*) AS total FROM dbo.Users WHERE Phone = @phone AND UserId <> @userId', { phone, userId });
    if (dup.recordset[0].total > 0) throw ApiError.conflict('Số điện thoại đã được tài khoản khác sử dụng', 'PHONE_TAKEN');
  }
  if (provinceId) {
    // Website chỉ phục vụ khách ở Hà Nội: tỉnh trong hồ sơ (nếu chọn) phải là Hà Nội
    const p = await db.query('SELECT COUNT(*) AS ok FROM dbo.Provinces WHERE ProvinceId = @provinceId AND Slug = @slug', { provinceId, slug: SERVICE_AREA.PROVINCE_SLUG });
    if (!p.recordset[0].ok) throw ApiError.badRequest(`${SHOWROOM.NAME} chỉ phục vụ khách hàng tại ${SERVICE_AREA.PROVINCE_NAME}`);
  }
  await db.query(
    `UPDATE dbo.Users SET FullName = @fullName, Phone = @phone, Bio = @bio, ProvinceId = @provinceId, UpdatedAt = SYSUTCDATETIME()
     WHERE UserId = @userId`,
    { fullName: fullName.trim(), phone: phone || null, bio: bio || null, provinceId: provinceId || null, userId }
  );
  await audit.log({ userId, action: 'PROFILE_UPDATE', entityType: 'User', entityId: userId, ip: client.ip, userAgent: client.userAgent });
  return getProfile(userId);
}

async function updateAvatar(userId, url) {
  const old = await db.query('SELECT AvatarUrl AS url FROM dbo.Users WHERE UserId = @userId', { userId });
  await db.query('UPDATE dbo.Users SET AvatarUrl = @url, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @userId', { url, userId });
  if (old.recordset[0] && old.recordset[0].url) await deleteUploadedFile(old.recordset[0].url);
  return { avatarUrl: url };
}

/**
 * Trang công khai của showroom TUAN ANH 88. Chỉ tài khoản showroom mới có trang công khai:
 * khách hàng không phải người bán nên không bao giờ bị lộ thông tin ra ngoài.
 */
async function publicProfile(userId) {
  const result = await db.query(
    `SELECT u.UserId AS id, u.FullName AS fullName, u.AvatarUrl AS avatarUrl, u.Bio AS bio, u.CreatedAt AS memberSince,
            u.Phone AS phone, p.Name AS provinceName, u.Status AS status
     FROM dbo.Users u LEFT JOIN dbo.Provinces p ON p.ProvinceId = u.ProvinceId
     WHERE u.UserId = @userId
       AND EXISTS (SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.RoleId = ur.RoleId WHERE ur.UserId = u.UserId AND r.Code = @showroomRole);
     SELECT
       (SELECT COUNT(*) FROM dbo.Cars WHERE SellerId = @userId AND Status = 'APPROVED') AS activeCars,
       (SELECT COUNT(*) FROM dbo.Cars WHERE SellerId = @userId AND Status = 'SOLD') AS soldCars;`,
    { userId, showroomRole: SHOWROOM.ROLE }
  );
  const user = result.recordsets[0][0];
  if (!user || user.status !== 'ACTIVE') throw ApiError.notFound(`Không tìm thấy trang showroom ${SHOWROOM.NAME}`);
  const { status, ...rest } = user;
  return { ...rest, serviceArea: SERVICE_AREA.PROVINCE_NAME, ...result.recordsets[1][0] };
}

/** Lịch sử hoạt động của chính người dùng (đọc từ AuditLogs) */
async function activity(userId, { page, pageSize }) {
  const result = await db.query(
    `SELECT AuditLogId AS id, Action AS action, EntityType AS entityType, EntityId AS entityId, IpAddress AS ipAddress,
            CreatedAt AS createdAt, COUNT(*) OVER() AS totalCount
     FROM dbo.AuditLogs WHERE UserId = @userId
     ORDER BY CreatedAt DESC, AuditLogId DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    { userId, offset: (page - 1) * pageSize, pageSize }
  );
  const rows = result.recordset;
  return pageResult(rows.map(({ totalCount, ...r }) => ({ ...r, id: Number(r.id) })), rows.length ? rows[0].totalCount : 0, { page, pageSize });
}

module.exports = { getProfile, updateProfile, updateAvatar, publicProfile, activity };
