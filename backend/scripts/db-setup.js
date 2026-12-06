'use strict';
/**
 * Tạo cơ sở dữ liệu và nạp dữ liệu bằng một lệnh: npm run db:setup
 * Chạy lần lượt database/01 -> 05 (thêm cờ --no-sample để bỏ dữ liệu mẫu).
 * CẢNH BÁO: script 02 xóa và tạo lại toàn bộ bảng.
 */
const fs = require('fs');
const path = require('path');
const { config } = require('../src/config/env');
const db = require('../src/config/database');

const DB_DIR = path.resolve(__dirname, '..', '..', 'database');
const withSample = !process.argv.includes('--no-sample');
const files = ['01_create_database.sql', '02_schema.sql', '03_seed_master.sql', '04_seed_admins.sql'];
if (withSample) files.push('05_seed_sample.sql');

/** Tách script theo dòng GO (giống SSMS) */
function splitBatches(sqlText) {
  return sqlText
    .replace(/^\uFEFF/, '')
    .split(/^\s*GO\s*;?\s*$/gim)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);
}

async function runFile(pool, file) {
  const text = fs.readFileSync(path.join(DB_DIR, file), 'utf8');
  const batches = splitBatches(text);
  for (const batch of batches) {
    // Bỏ lệnh USE vì đã kết nối đúng cơ sở dữ liệu
    const cleaned = batch.replace(/^\s*USE\s+\[?\w+\]?\s*;?\s*$/gim, '').trim();
    if (!cleaned) continue;
    const request = pool.request();
    request.on('info', (info) => console.log(`   ${info.message}`));
    await request.batch(cleaned);
  }
  console.log(`✔ ${file} (${batches.length} khối lệnh)`);
}

async function main() {
  if (!/^[A-Za-z0-9_]+$/.test(config.db.database)) throw new Error('DB_NAME chỉ được gồm chữ, số, gạch dưới');
  console.log(`Kết nối SQL Server ${config.db.server}${config.db.instanceName ? `\\${config.db.instanceName}` : `:${config.db.port}`} ...`);

  // Bước 1 chạy trên master để tạo cơ sở dữ liệu
  const master = await new db.sql.ConnectionPool(db.buildPoolConfig('master')).connect();
  const createSql = fs.readFileSync(path.join(DB_DIR, files[0]), 'utf8').replace(/CarMarket/g, config.db.database);
  for (const batch of splitBatches(createSql)) {
    const cleaned = batch.replace(/^\s*USE\s+\[?\w+\]?\s*;?\s*$/gim, '').trim();
    if (cleaned) await master.request().batch(cleaned);
  }
  await master.close();
  console.log(`✔ ${files[0]}`);

  const pool = await new db.sql.ConnectionPool(db.buildPoolConfig(config.db.database)).connect();
  for (const file of files.slice(1)) {
    await runFile(pool, file);
  }
  const check = await pool.request().query(`
    SELECT (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo')) AS tables,
           (SELECT COUNT(*) FROM dbo.Users u JOIN dbo.UserRoles ur ON ur.UserId = u.UserId JOIN dbo.Roles r ON r.RoleId = ur.RoleId WHERE r.Code = 'ADMIN') AS admins,
           (SELECT COUNT(*) FROM dbo.Cars) AS cars`);
  const r = check.recordset[0];
  console.log(`\nHoàn tất: ${r.tables} bảng, ${r.admins} tài khoản Admin, ${r.cars} tin đăng.`);
  console.log('Tài khoản Admin: admin1@carmarket.vn ... admin6@carmarket.vn, mật khẩu CarMarket@2026');
  console.log('Tài khoản showroom: tuananh88@carmarket.vn, mật khẩu TuanAnh88@2026');
  await pool.close();
}

main().catch((err) => {
  console.error(`\n✘ Lỗi: ${err.message}`);
  if (err.code === 'ELOGIN') console.error('  Sai DB_USER/DB_PASSWORD hoặc SQL Server chưa bật chế độ đăng nhập SQL Server Authentication.');
  if (err.code === 'ESOCKET' || err.code === 'ETIMEOUT') console.error('  Không tới được SQL Server: kiểm tra dịch vụ đang chạy, TCP/IP đã bật, cổng 1433 hoặc DB_INSTANCE.');
  process.exit(1);
});
