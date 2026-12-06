'use strict';
/**
 * Sao lưu cơ sở dữ liệu bằng lệnh BACKUP DATABASE của SQL Server.
 * Lưu ý: thư mục BACKUP_DIR nằm trên MÁY CHẠY SQL SERVER và tài khoản kết nối cần quyền sao lưu
 * (vai trò db_backupoperator hoặc sysadmin).
 */
const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const { config } = require('../config/env');
const audit = require('./audit.service');

function timestamp(d = new Date()) {
  const vn = new Date(d.getTime() + 7 * 3600000);
  const p = (n) => String(n).padStart(2, '0');
  return `${vn.getUTCFullYear()}${p(vn.getUTCMonth() + 1)}${p(vn.getUTCDate())}_${p(vn.getUTCHours())}${p(vn.getUTCMinutes())}${p(vn.getUTCSeconds())}`;
}

async function runBackup({ userId = null, reason = 'manual' } = {}) {
  if (!/^[A-Za-z0-9_]+$/.test(config.db.database)) throw new Error('Tên cơ sở dữ liệu không hợp lệ');
  const sep = config.backup.dir.includes('\\') ? '\\' : '/';
  const file = `${config.backup.dir.replace(/[\\/]+$/, '')}${sep}${config.db.database}_${timestamp()}.bak`;
  // Tên cơ sở dữ liệu đã được kiểm tra chỉ gồm chữ, số, gạch dưới; đường dẫn đi qua tham số
  await db.query(`BACKUP DATABASE [${config.db.database}] TO DISK = @file WITH INIT, CHECKSUM, NAME = N'Car Market backup'`, { file });
  await audit.log({ userId, action: 'DATABASE_BACKUP', entityType: 'Database', entityId: config.db.database, details: { file, reason } });
  cleanupOldBackups();
  return { file };
}

/** Xóa bản sao lưu cũ hơn BACKUP_KEEP_DAYS ngày (chỉ khi thư mục nằm trên cùng máy với ứng dụng) */
function cleanupOldBackups() {
  const dir = config.backup.dir;
  const limit = Date.now() - config.backup.keepDays * 86400000;
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!name.startsWith(`${config.db.database}_`) || !name.endsWith('.bak')) continue;
      const full = path.join(dir, name);
      if (fs.statSync(full).mtimeMs < limit) fs.unlinkSync(full);
    }
  } catch (err) {
    // thư mục ở máy khác hoặc không có quyền: bỏ qua
  }
}

module.exports = { runBackup, timestamp };
