'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');
const audit = require('./audit.service');
const mailService = require('./mail.service');
const { ROLES, SHOWROOM } = require('../config/constants');

// Băm giả để thời gian phản hồi như nhau dù email có tồn tại hay không (chống dò tài khoản)
const DUMMY_HASH = bcrypt.hashSync('khong-phai-mat-khau-that', 10);

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

/** Tải thông tin đăng nhập + vai trò + quyền của người dùng (dùng ở mỗi yêu cầu) */
async function getAuthContext(userId) {
  if (!Number.isInteger(userId) || userId <= 0) return null;
  const result = await db.query(
    `SELECT UserId AS id, Email AS email, FullName AS fullName, AvatarUrl AS avatarUrl, Phone AS phone,
            Status AS status, TokenVersion AS tokenVersion
     FROM dbo.Users WHERE UserId = @userId;
     SELECT r.Code AS code
     FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.RoleId = ur.RoleId
     WHERE ur.UserId = @userId;
     SELECT DISTINCT p.Code AS code
     FROM dbo.UserRoles ur
     JOIN dbo.RolePermissions rp ON rp.RoleId = ur.RoleId
     JOIN dbo.Permissions p ON p.PermissionId = rp.PermissionId
     WHERE ur.UserId = @userId;`,
    { userId }
  );
  const user = result.recordsets[0][0];
  if (!user) return null;
  return {
    ...user,
    roles: result.recordsets[1].map((r) => r.code),
    permissions: new Set(result.recordsets[2].map((p) => p.code)),
  };
}

/** Dữ liệu người dùng an toàn để trả về trình duyệt */
function toPublicUser(ctx) {
  if (!ctx) return null;
  return {
    id: ctx.id,
    email: ctx.email,
    fullName: ctx.fullName,
    avatarUrl: ctx.avatarUrl,
    phone: ctx.phone,
    roles: ctx.roles,
    permissions: [...ctx.permissions].sort(),
    isAdminArea: ctx.permissions.has('admin.access'),
    // Chỉ tài khoản showroom TUAN ANH 88 có quyền đăng bán xe
    isSeller: ctx.permissions.has('car.create'),
    isShowroom: ctx.roles.includes(SHOWROOM.ROLE),
  };
}

async function register({ fullName, email, phone, password }, client) {
  const normalizedEmail = email.trim().toLowerCase();
  const exists = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM dbo.Users WHERE Email = @email) AS emailCount,
       (SELECT COUNT(*) FROM dbo.Users WHERE Phone = @phone) AS phoneCount`,
    { email: normalizedEmail, phone: phone || null }
  );
  if (exists.recordset[0].emailCount > 0) throw ApiError.conflict('Email này đã được đăng ký', 'EMAIL_TAKEN');
  if (phone && exists.recordset[0].phoneCount > 0) throw ApiError.conflict('Số điện thoại này đã được đăng ký', 'PHONE_TAKEN');

  const hash = await bcrypt.hash(password, config.auth.bcryptRounds);
  const userId = await db.withTransaction(async (tx) => {
    const inserted = await tx.query(
      `INSERT INTO dbo.Users (Email, PasswordHash, FullName, Phone)
       OUTPUT INSERTED.UserId AS id
       VALUES (@email, @hash, @fullName, @phone)`,
      { email: normalizedEmail, hash, fullName: fullName.trim(), phone: phone || null }
    );
    const id = inserted.recordset[0].id;
    await tx.query(
      `INSERT INTO dbo.UserRoles (UserId, RoleId)
       SELECT @userId, RoleId FROM dbo.Roles WHERE Code = @role`,
      { userId: id, role: ROLES.CUSTOMER }
    );
    return id;
  });
  await audit.log({ userId, action: 'REGISTER', entityType: 'User', entityId: userId, ip: client.ip, userAgent: client.userAgent });
  return getAuthContext(userId);
}

async function login({ email, password }, client) {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await db.query(
    'SELECT UserId AS id, PasswordHash AS hash, Status AS status, LockReason AS lockReason FROM dbo.Users WHERE Email = @email',
    { email: normalizedEmail }
  );
  const row = result.recordset[0];
  const ok = await bcrypt.compare(password, row ? row.hash : DUMMY_HASH);
  if (!row || !ok) {
    await audit.log({
      userId: row ? row.id : null, action: 'LOGIN_FAILED', entityType: 'User', entityId: row ? row.id : null,
      details: { email: normalizedEmail.slice(0, 100) }, ip: client.ip, userAgent: client.userAgent,
    });
    throw new ApiError(401, 'Email hoặc mật khẩu không đúng', 'INVALID_CREDENTIALS');
  }
  if (row.status !== 'ACTIVE') {
    throw new ApiError(403, `Tài khoản đã bị khóa${row.lockReason ? `: ${row.lockReason}` : ''}. Vui lòng liên hệ quản trị viên.`, 'ACCOUNT_LOCKED');
  }
  await db.query('UPDATE dbo.Users SET LastLoginAt = SYSUTCDATETIME() WHERE UserId = @id', { id: row.id });
  await audit.log({ userId: row.id, action: 'LOGIN_SUCCESS', entityType: 'User', entityId: row.id, ip: client.ip, userAgent: client.userAgent });
  return getAuthContext(row.id);
}

async function changePassword(userId, { currentPassword, newPassword }, client) {
  const result = await db.query('SELECT PasswordHash AS hash FROM dbo.Users WHERE UserId = @userId', { userId });
  const row = result.recordset[0];
  if (!row) throw ApiError.notFound('Không tìm thấy tài khoản');
  const ok = await bcrypt.compare(currentPassword, row.hash);
  if (!ok) throw ApiError.badRequest('Mật khẩu hiện tại không đúng');
  if (await bcrypt.compare(newPassword, row.hash)) throw ApiError.badRequest('Mật khẩu mới phải khác mật khẩu hiện tại');
  const hash = await bcrypt.hash(newPassword, config.auth.bcryptRounds);
  await db.query(
    `UPDATE dbo.Users
     SET PasswordHash = @hash, TokenVersion = TokenVersion + 1, UpdatedAt = SYSUTCDATETIME(),
         PasswordResetTokenHash = NULL, PasswordResetExpiresAt = NULL
     WHERE UserId = @userId`,
    { hash, userId }
  );
  await audit.log({ userId, action: 'PASSWORD_CHANGE', entityType: 'User', entityId: userId, ip: client.ip, userAgent: client.userAgent });
  return getAuthContext(userId);
}

/** Luôn trả lời giống nhau để không lộ email nào đã đăng ký */
async function forgotPassword(email, client) {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await db.query(
    "SELECT UserId AS id, FullName AS fullName FROM dbo.Users WHERE Email = @email AND Status = 'ACTIVE'",
    { email: normalizedEmail }
  );
  const user = result.recordset[0];
  if (!user) return { devResetUrl: null };

  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + config.auth.resetTokenMinutes * 60 * 1000);
  await db.query(
    `UPDATE dbo.Users SET PasswordResetTokenHash = @hash, PasswordResetExpiresAt = @expires WHERE UserId = @id`,
    { hash: sha256(token), expires, id: user.id }
  );
  const resetUrl = `${config.appUrl}/reset-password.html?token=${token}`;
  const sent = await mailService.send({
    to: normalizedEmail,
    subject: 'TUAN ANH 88 - Đặt lại mật khẩu',
    text: `Xin chào ${user.fullName},\n\nBạn vừa yêu cầu đặt lại mật khẩu. Mở liên kết sau trong ${config.auth.resetTokenMinutes} phút:\n${resetUrl}\n\nNếu không phải bạn, hãy bỏ qua email này.`,
  });
  await audit.log({ userId: user.id, action: 'PASSWORD_RESET_REQUEST', entityType: 'User', entityId: user.id, ip: client.ip, userAgent: client.userAgent });
  // Khi chưa cấu hình email (máy phát triển), trả liên kết để chạy thử được
  return { devResetUrl: !sent && !config.isProduction ? resetUrl : null };
}

async function resetPassword({ token, newPassword }, client) {
  const result = await db.query(
    `SELECT UserId AS id FROM dbo.Users
     WHERE PasswordResetTokenHash = @hash AND PasswordResetExpiresAt > SYSUTCDATETIME() AND Status = 'ACTIVE'`,
    { hash: sha256(token) }
  );
  const user = result.recordset[0];
  if (!user) throw ApiError.badRequest('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn');
  const hash = await bcrypt.hash(newPassword, config.auth.bcryptRounds);
  await db.query(
    `UPDATE dbo.Users
     SET PasswordHash = @hash, TokenVersion = TokenVersion + 1, PasswordResetTokenHash = NULL,
         PasswordResetExpiresAt = NULL, UpdatedAt = SYSUTCDATETIME()
     WHERE UserId = @id`,
    { hash, id: user.id }
  );
  await audit.log({ userId: user.id, action: 'PASSWORD_RESET', entityType: 'User', entityId: user.id, ip: client.ip, userAgent: client.userAgent });
}

async function logout(userId, client) {
  if (userId) await audit.log({ userId, action: 'LOGOUT', entityType: 'User', entityId: userId, ip: client.ip, userAgent: client.userAgent });
}

module.exports = { getAuthContext, toPublicUser, register, login, changePassword, forgotPassword, resetPassword, logout, sha256 };
