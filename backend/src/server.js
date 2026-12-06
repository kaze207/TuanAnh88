'use strict';
const http = require('http');
const cron = require('node-cron');
const { config, assertConfig } = require('./config/env');
const { createApp } = require('./app');
const { initSockets } = require('./sockets');
const db = require('./config/database');
const backupService = require('./services/backup.service');

const problems = assertConfig();
if (problems.length) {
  console.error('\n[cấu hình] Chưa thể khởi động vì file .env chưa đúng:');
  problems.forEach((p) => console.error(`  - ${p}`));
  console.error('Hãy sao chép backend/.env.example thành backend/.env rồi điền thông tin.\n');
  process.exit(1);
}

const app = createApp();
const server = http.createServer(app);
initSockets(server);

server.listen(config.port, async () => {
  console.log(`\nTUAN ANH 88 đang chạy tại ${config.appUrl}`);
  try {
    const r = await db.query("SELECT DB_NAME() AS name, (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo')) AS tableCount");
    console.log(`[database] Đã kết nối ${r.recordset[0].name} (${r.recordset[0].tableCount} bảng)`);
  } catch (err) {
    console.error(`[database] Chưa kết nối được SQL Server: ${err.message}`);
    console.error('  Kiểm tra: SQL Server đang chạy, đã bật TCP/IP cổng 1433, thông tin DB_* trong file .env đúng.');
  }
});

if (config.backup.enabled) {
  if (cron.validate(config.backup.cron)) {
    cron.schedule(config.backup.cron, async () => {
      try {
        const { file } = await backupService.runBackup({ reason: 'scheduled' });
        console.log(`[backup] Đã sao lưu: ${file}`);
      } catch (err) {
        console.error(`[backup] Sao lưu tự động thất bại: ${err.message}`);
      }
    }, { timezone: 'Asia/Ho_Chi_Minh', noOverlap: true });
    console.log(`[backup] Đã bật sao lưu tự động theo lịch "${config.backup.cron}"`);
  } else {
    console.error(`[backup] BACKUP_CRON không hợp lệ: ${config.backup.cron}`);
  }
}

async function shutdown(signal) {
  console.log(`\nNhận tín hiệu ${signal}, đang tắt máy chủ...`);
  server.close(async () => {
    await db.closePool().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
