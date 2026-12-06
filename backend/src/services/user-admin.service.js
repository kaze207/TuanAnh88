'use strict';
/** Quản lý tài khoản và phân quyền (khu vực quản trị) */
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const { escapeLike } = require('../utils/text');
const audit = require('./audit.service');
const notificationService = require('./notification.service');
const showroomService = require('./showroom.service');
const { SHOWROOM, SHOWROOM_ONLY_PERMISSIONS } = require('../config/constants');

async function list({ q, status, role, page, pageSize }) {
  const params = { offset: (page - 1) * pageSize, pageSize };
  const where = ['1 = 1'];
  if (q && q.trim()) {
    params.kw = `%${escapeLike(q.trim())}%`;
    where.push('(u.Email LIKE @kw OR u.FullName LIKE @kw OR u.Phone LIKE @kw)');
  }
  if (status) { params.status = status; where.push('u.Status = @status'); }
  if (role) {
    params.role = role;
    where.push('EXISTS (SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.RoleId = ur.RoleId WHERE ur.UserId = u.UserId AND r.Code = @role)');
  }
  const result = await db.query(
    `SELECT u.UserId AS id, u.Email AS email, u.FullName AS fullName, u.Phone AS phone, u.Status AS status,
            u.LockReason AS lockReason, u.CreatedAt AS createdAt, u.LastLoginAt AS lastLoginAt, p.Name AS provinceName,
            (SELECT COUNT(*) FROM dbo.Cars c WHERE c.SellerId = u.UserId) AS carCount,
            COUNT(*) OVER() AS totalCount
     FROM dbo.Users u LEFT JOIN dbo.Provinces p ON p.ProvinceId = u.ProvinceId
     WHERE ${where.join(' AND ')}
     ORDER BY u.CreatedAt DESC, u.UserId DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    params
  );
  const rows = result.recordset;
  const ids = rows.map((r) => r.id);
  let roleMap = {};
  if (ids.length) {
    const rp = {};
    const listIds = db.inList('u', ids, rp);
    const roles = await db.query(
      `SELECT ur.UserId AS userId, r.Code AS code FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.RoleId = ur.RoleId WHERE ur.UserId IN (${listIds})`,
      rp
    );
    roleMap = roles.recordset.reduce((acc, r) => { (acc[r.userId] = acc[r.userId] || []).push(r.code); return acc; }, {});
  }
  return pageResult(rows.map(({ totalCount, ...r }) => ({ ...r, roles: roleMap[r.id] || [] })), rows.length ? rows[0].totalCount : 0, { page, pageSize });
}

async function detail(userId) {
  const result = await db.query(
    `SELECT u.UserId AS id, u.Email AS email, u.FullName AS fullName, u.Phone AS phone, u.Status AS status, u.LockReason AS lockReason,
            u.Bio AS bio, u.AvatarUrl AS avatarUrl, u.CreatedAt AS createdAt, u.LastLoginAt AS lastLoginAt, p.Name AS provinceName
     FROM dbo.Users u LEFT JOIN dbo.Provinces p ON p.ProvinceId = u.ProvinceId WHERE u.UserId = @id;
     SELECT r.Code AS code, r.Name AS name FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.RoleId = ur.RoleId WHERE ur.UserId = @id;
     SELECT Status AS status, COUNT(*) AS total FROM dbo.Cars WHERE SellerId = @id GROUP BY Status;
     SELECT
       (SELECT COUNT(*) FROM dbo.Appointments WHERE BuyerId = @id) AS appointmentCount,
       (SELECT COUNT(*) FROM dbo.Transactions WHERE BuyerId = @id AND Status = 'COMPLETED') AS boughtCount,
       (SELECT COUNT(*) FROM dbo.Reports WHERE ReportedUserId = @id) AS reportedCount;
     SELECT TOP (20) Action AS action, EntityType AS entityType, EntityId AS entityId, IpAddress AS ipAddress, CreatedAt AS createdAt
     FROM dbo.AuditLogs WHERE UserId = @id ORDER BY CreatedAt DESC;`,
    { id: userId }
  );
  const user = result.recordsets[0][0];
  if (!user) throw ApiError.notFound('Không tìm thấy tài khoản');
  return {
    ...user,
    roles: result.recordsets[1],
    carStatusCounts: Object.fromEntries(result.recordsets[2].map((r) => [r.status, r.total])),
    stats: result.recordsets[3][0],
    recentActivity: result.recordsets[4],
  };
}

async function countActiveAdmins(runner, excludeUserId) {
  const result = await runner.query(
    `SELECT COUNT(*) AS total FROM dbo.Users u
     JOIN dbo.UserRoles ur ON ur.UserId = u.UserId JOIN dbo.Roles r ON r.RoleId = ur.RoleId
     WHERE r.Code = 'ADMIN' AND u.Status = 'ACTIVE' AND u.UserId <> @excludeUserId`,
    { excludeUserId }
  );
  return result.recordset[0].total;
}

async function setLock(userId, admin, locked, reason, client) {
  if (userId === admin.id) throw ApiError.badRequest('Bạn không thể tự khóa tài khoản của mình');
  await db.withTransaction(async (tx) => {
    const r = await tx.query(
      `SELECT u.Status AS status,
         CASE WHEN EXISTS (SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles ro ON ro.RoleId = ur.RoleId WHERE ur.UserId = u.UserId AND ro.Code = 'ADMIN') THEN 1 ELSE 0 END AS isAdmin
       FROM dbo.Users u WITH (UPDLOCK) WHERE u.UserId = @userId`,
      { userId }
    );
    const target = r.recordset[0];
    if (!target) throw ApiError.notFound('Không tìm thấy tài khoản');
    if (locked && target.isAdmin && !admin.roles.includes('ADMIN')) throw ApiError.forbidden('Chỉ Admin mới khóa được tài khoản Admin');
    if (locked && target.isAdmin && (await countActiveAdmins(tx, userId)) === 0) {
      throw ApiError.conflict('Phải còn ít nhất một tài khoản Admin đang hoạt động');
    }
    await tx.query(
      `UPDATE dbo.Users SET Status = @status, LockReason = @reason,
         TokenVersion = TokenVersion + CASE WHEN @locked = 1 THEN 1 ELSE 0 END, UpdatedAt = SYSUTCDATETIME()
       WHERE UserId = @userId`,
      { status: locked ? 'LOCKED' : 'ACTIVE', reason: locked ? reason : null, locked: locked ? 1 : 0, userId }
    );
  });
  await audit.log({ userId: admin.id, action: locked ? 'USER_LOCK' : 'USER_UNLOCK', entityType: 'User', entityId: userId, details: reason ? { reason } : null, ip: client.ip, userAgent: client.userAgent });
  if (!locked) {
    await notificationService.notify(userId, { type: 'ACCOUNT_UNLOCKED', title: 'Tài khoản đã được mở khóa', content: 'Bạn có thể tiếp tục sử dụng website TUAN ANH 88.' });
  }
  return { id: userId, status: locked ? 'LOCKED' : 'ACTIVE' };
}

/**
 * Gán vai trò. Vai trò showroom (mã SELLER) cố định cho đúng một tài khoản showroom TUAN ANH 88:
 * không gán thêm cho ai và không gỡ khỏi tài khoản showroom. Nhờ vậy khách hàng không bao giờ thành người bán.
 */
async function assignRoles(userId, admin, roles, client) {
  if (userId === admin.id && !roles.includes('ADMIN')) {
    throw ApiError.badRequest('Bạn không thể tự gỡ vai trò Admin của mình');
  }
  await db.withTransaction(async (tx) => {
    const exists = await tx.query(
      `SELECT COUNT(*) AS ok,
         (SELECT COUNT(*) FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.RoleId = ur.RoleId WHERE ur.UserId = @userId AND r.Code = @showroomRole) AS isShowroom
       FROM dbo.Users WITH (UPDLOCK) WHERE UserId = @userId`,
      { userId, showroomRole: SHOWROOM.ROLE }
    );
    if (!exists.recordset[0].ok) throw ApiError.notFound('Không tìm thấy tài khoản');
    const isShowroom = exists.recordset[0].isShowroom > 0;
    const wantsShowroom = roles.includes(SHOWROOM.ROLE);
    if (wantsShowroom && !isShowroom) {
      throw ApiError.badRequest(`Chỉ tài khoản showroom ${SHOWROOM.NAME} được bán xe. Không thể gán vai trò showroom cho tài khoản khác.`);
    }
    if (!wantsShowroom && isShowroom) {
      throw ApiError.badRequest(`Không thể gỡ vai trò showroom khỏi tài khoản ${SHOWROOM.NAME}, nếu gỡ website sẽ không còn người bán.`);
    }
    if (!roles.includes('ADMIN') && (await countActiveAdmins(tx, userId)) === 0) {
      throw ApiError.conflict('Phải còn ít nhất một tài khoản Admin đang hoạt động');
    }
    await tx.query('DELETE FROM dbo.UserRoles WHERE UserId = @userId', { userId });
    for (const code of roles) {
      await tx.query(
        'INSERT INTO dbo.UserRoles (UserId, RoleId, AssignedBy) SELECT @userId, RoleId, @adminId FROM dbo.Roles WHERE Code = @code',
        { userId, adminId: admin.id, code }
      );
    }
  });
  showroomService.invalidate();
  await audit.log({ userId: admin.id, action: 'ROLE_ASSIGN', entityType: 'User', entityId: userId, details: { roles }, ip: client.ip, userAgent: client.userAgent });
  return { id: userId, roles };
}

async function rolesWithPermissions() {
  const result = await db.query(
    `SELECT RoleId AS id, Code AS code, Name AS name, Description AS description,
            (SELECT COUNT(*) FROM dbo.UserRoles ur WHERE ur.RoleId = r.RoleId) AS userCount
     FROM dbo.Roles r ORDER BY RoleId;
     SELECT PermissionId AS id, Code AS code, Name AS name, GroupName AS groupName FROM dbo.Permissions ORDER BY PermissionId;
     SELECT RoleId AS roleId, PermissionId AS permissionId FROM dbo.RolePermissions;`
  );
  const [roles, permissions, links] = result.recordsets;
  return {
    roles: roles.map((r) => ({ ...r, permissionIds: links.filter((l) => l.roleId === r.id).map((l) => l.permissionId), editable: r.code !== 'ADMIN' })),
    permissions,
    // Giao diện dùng để khóa các ô quyền bán xe ở mọi vai trò khác vai trò showroom
    showroomRole: SHOWROOM.ROLE,
    showroomOnlyPermissions: [...SHOWROOM_ONLY_PERMISSIONS],
  };
}

/**
 * Phân quyền cho vai trò. Vai trò ADMIN luôn giữ toàn quyền quản trị nên không sửa được.
 * Các quyền bán xe (đăng tin, quản lý tin, xử lý lịch hẹn, tạo giao dịch) chỉ thuộc vai trò showroom.
 */
async function setRolePermissions(roleId, admin, permissionIds, client) {
  const role = await db.query('SELECT Code AS code FROM dbo.Roles WHERE RoleId = @roleId', { roleId });
  if (!role.recordset[0]) throw ApiError.notFound('Không tìm thấy vai trò');
  if (role.recordset[0].code === 'ADMIN') throw ApiError.badRequest('Vai trò Admin luôn có toàn quyền quản trị, không thể sửa');
  if (permissionIds.length) {
    const p = {};
    const list = db.inList('p', permissionIds, p);
    const check = await db.query(`SELECT PermissionId AS id, Code AS code FROM dbo.Permissions WHERE PermissionId IN (${list})`, p);
    if (check.recordset.length !== permissionIds.length) throw ApiError.badRequest('Danh sách quyền có mục không hợp lệ');
    const sellingPerms = check.recordset.filter((x) => SHOWROOM_ONLY_PERMISSIONS.includes(x.code));
    if (role.recordset[0].code !== SHOWROOM.ROLE && sellingPerms.length) {
      throw ApiError.badRequest(`Quyền bán xe chỉ dành cho showroom ${SHOWROOM.NAME}, không cấp cho vai trò khác`);
    }
  }
  await db.withTransaction(async (tx) => {
    await tx.query('DELETE FROM dbo.RolePermissions WHERE RoleId = @roleId', { roleId });
    for (const permissionId of permissionIds) {
      await tx.query('INSERT INTO dbo.RolePermissions (RoleId, PermissionId) VALUES (@roleId, @permissionId)', { roleId, permissionId });
    }
  });
  await audit.log({ userId: admin.id, action: 'ROLE_PERMISSIONS_UPDATE', entityType: 'Role', entityId: roleId, details: { role: role.recordset[0].code, permissionIds }, ip: client.ip, userAgent: client.userAgent });
  return { id: roleId, permissionIds };
}

module.exports = { list, detail, setLock, assignRoles, rolesWithPermissions, setRolePermissions };
