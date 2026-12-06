/* =====================================================================
   CAR MARKET - Bước 1: Tạo cơ sở dữ liệu
   Hệ quản trị: Microsoft SQL Server 2017 trở lên (khuyên dùng 2019/2022)
   Cách chạy: mở file trong SQL Server Management Studio (SSMS) rồi bấm Execute (F5)
   ===================================================================== */
USE master;
GO

IF DB_ID(N'CarMarket') IS NULL
BEGIN
    -- Đối chiếu tiếng Việt, không phân biệt hoa thường, phân biệt dấu
    CREATE DATABASE CarMarket COLLATE Vietnamese_CI_AS;
END
GO

-- Mức tương thích 130 trở lên để dùng được ISJSON, STRING_SPLIT, DROP ... IF EXISTS
DECLARE @level INT = (SELECT compatibility_level FROM sys.databases WHERE name = N'CarMarket');
IF @level < 130
    EXEC(N'ALTER DATABASE CarMarket SET COMPATIBILITY_LEVEL = 130');
GO

PRINT N'Đã sẵn sàng cơ sở dữ liệu CarMarket';
GO
