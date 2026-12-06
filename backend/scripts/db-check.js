'use strict';
/** Kiểm tra nhanh kết nối và dữ liệu: npm run db:check */
const db = require('../src/config/database');

const EXPECTED = ['Users', 'Roles', 'Permissions', 'UserRoles', 'RolePermissions', 'Brands', 'Models', 'BodyTypes', 'FuelTypes',
  'Transmissions', 'Provinces', 'Districts', 'Wards', 'Cars', 'CarImages', 'Features', 'CarFeatures', 'Favorites', 'Conversations',
  'Messages', 'Appointments', 'Transactions', 'TransactionStatusHistory', 'Reviews', 'Reports', 'Notifications', 'AuditLogs', 'ModerationLogs'];

(async () => {
  try {
    const v = await db.query('SELECT @@VERSION AS version, DB_NAME() AS name');
    console.log(`✔ Kết nối thành công tới "${v.recordset[0].name}"`);
    console.log(`  ${v.recordset[0].version.split('\n')[0]}`);
    const t = await db.query("SELECT name FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo')");
    const names = new Set(t.recordset.map((r) => r.name));
    const missing = EXPECTED.filter((n) => !names.has(n));
    console.log(missing.length ? `✘ Thiếu bảng: ${missing.join(', ')}` : '✔ Đủ 28 bảng');
    const a = await db.query(`SELECT u.Email AS email FROM dbo.Users u JOIN dbo.UserRoles ur ON ur.UserId = u.UserId
      JOIN dbo.Roles r ON r.RoleId = ur.RoleId WHERE r.Code = 'ADMIN' ORDER BY u.UserId`);
    console.log(`✔ ${a.recordset.length} tài khoản Admin: ${a.recordset.map((r) => r.email).join(', ')}`);
    const c = await db.query('SELECT Status AS status, COUNT(*) AS total FROM dbo.Cars GROUP BY Status');
    console.log(`✔ Tin đăng: ${c.recordset.map((r) => `${r.status}=${r.total}`).join(', ') || 'chưa có'}`);
    await db.closePool();
  } catch (err) {
    console.error(`✘ ${err.message}`);
    process.exit(1);
  }
})();
