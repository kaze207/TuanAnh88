/* =====================================================================
   CAR MARKET - Sao lưu và khôi phục cơ sở dữ liệu
   Lưu ý: thư mục đích phải tồn tại và tài khoản dịch vụ SQL Server phải có quyền ghi.
   Gợi ý: tạo thư mục C:\CarMarketBackup trước khi chạy.
   Có thể sao lưu tự động bằng: npm run db:backup (xem README, mục Sao lưu)
   ===================================================================== */
USE master;
GO

/* ---------- 1. SAO LƯU ĐẦY ĐỦ ---------- */
DECLARE @file NVARCHAR(400) = N'C:\CarMarketBackup\CarMarket_'
    + FORMAT(SYSDATETIME(), 'yyyyMMdd_HHmmss') + N'.bak';
BACKUP DATABASE CarMarket
    TO DISK = @file
    WITH INIT, CHECKSUM, STATS = 10,
         NAME = N'CarMarket - Full backup';
PRINT N'Đã sao lưu vào: ' + @file;
GO

/* ---------- 2. KIỂM TRA FILE SAO LƯU (đổi tên file cho đúng) ----------
RESTORE VERIFYONLY FROM DISK = N'C:\CarMarketBackup\CarMarket_20260101_120000.bak' WITH CHECKSUM;
*/

/* ---------- 3. KHÔI PHỤC (ghi đè cơ sở dữ liệu hiện tại) ----------
ALTER DATABASE CarMarket SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
RESTORE DATABASE CarMarket
    FROM DISK = N'C:\CarMarketBackup\CarMarket_20260101_120000.bak'
    WITH REPLACE, RECOVERY, STATS = 10;
ALTER DATABASE CarMarket SET MULTI_USER;
*/
