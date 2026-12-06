'use strict';
/**
 * Sao lưu thủ công: npm run db:backup
 * Muốn chạy tự động mỗi ngày mà không cần bật web: dùng Task Scheduler của Windows gọi lệnh này,
 * hoặc đặt BACKUP_ENABLED=true trong .env để máy chủ web tự sao lưu theo BACKUP_CRON.
 */
const db = require('../src/config/database');
const backupService = require('../src/services/backup.service');

backupService.runBackup({ reason: 'cli' })
  .then(async ({ file }) => {
    console.log(`✔ Đã sao lưu: ${file}`);
    await db.closePool();
  })
  .catch(async (err) => {
    console.error(`✘ Sao lưu thất bại: ${err.message}`);
    console.error('  Kiểm tra BACKUP_DIR có tồn tại trên máy chạy SQL Server và tài khoản có quyền BACKUP DATABASE.');
    await db.closePool().catch(() => {});
    process.exit(1);
  });
