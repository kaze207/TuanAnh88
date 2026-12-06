/* =====================================================================
   TUAN ANH 88 - Nâng cấp cơ sở dữ liệu đang chạy từ bản v4 sang v5:
   - Chỉ 1 tài khoản showroom TUAN ANH 88 (vai trò SELLER) được bán xe
   - Chỉ bán tại Hà Nội (30 khu vực kèm tọa độ)
   - Có thể chạy lại nhiều lần an toàn (idempotent)
   Lưu ý: Nếu chỉ dùng dữ liệu mẫu, chạy lại "npm run db:setup" sẽ nhanh hơn.
   ===================================================================== */
USE CarMarket;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

BEGIN TRANSACTION;

-- 1. Đổi tên và mô tả vai trò SELLER -> Showroom TUAN ANH 88
UPDATE dbo.Roles
SET Name = N'Showroom TUAN ANH 88',
    Description = N'Tài khoản duy nhất được bán xe trên website (chỉ tại Hà Nội)'
WHERE Code = 'SELLER';

UPDATE dbo.Roles
SET Description = N'Toàn quyền quản trị hệ thống, không giữ quyền bán xe'
WHERE Code = 'ADMIN';

UPDATE dbo.Roles
SET Description = N'Lưu xe yêu thích, đặt lịch xem xe, nhắn tin và đánh giá showroom'
WHERE Code = 'CUSTOMER';

UPDATE dbo.Permissions SET GroupName = N'Showroom'
WHERE Code IN ('car.create', 'car.manage_own', 'appointment.handle', 'transaction.create');

UPDATE dbo.Permissions SET Name = N'Nhắn tin giữa khách hàng và showroom' WHERE Code = 'message.use';
UPDATE dbo.Permissions SET Name = N'Đánh giá showroom sau giao dịch' WHERE Code = 'review.write';

-- Xác định ProvinceId Hà Nội và RoleId showroom
DECLARE @HaNoiId INT = (SELECT TOP (1) ProvinceId FROM dbo.Provinces WHERE Slug = 'ha-noi');
IF @HaNoiId IS NULL
    THROW 50010, N'Không tìm thấy tỉnh Hà Nội (Slug = ha-noi) trong dbo.Provinces', 1;

DECLARE @SellerRoleId INT = (SELECT TOP (1) RoleId FROM dbo.Roles WHERE Code = 'SELLER');
IF @SellerRoleId IS NULL
    THROW 50011, N'Không tìm thấy vai trò SELLER trong dbo.Roles', 1;

-- 2. Tạo tài khoản showroom tuananh88@carmarket.vn nếu chưa có (số điện thoại để NULL nếu bị trùng)
DECLARE @ShowroomUserId INT = (SELECT UserId FROM dbo.Users WHERE Email = 'tuananh88@carmarket.vn');
IF @ShowroomUserId IS NULL
BEGIN
    DECLARE @ShowroomPhone VARCHAR(15) = CASE
        WHEN EXISTS (SELECT 1 FROM dbo.Users WHERE Phone = '0900000088') THEN NULL
        ELSE '0900000088'
    END;
    INSERT INTO dbo.Users (Email, PasswordHash, FullName, Phone, Bio, ProvinceId, Status)
    VALUES (
        'tuananh88@carmarket.vn',
        '$2b$10$tDt5jfW/ZSZCtgWscGzAJeVHSFNNFHn6LWw3FATTm2OUnTvZTvqTG',
        N'TUAN ANH 88',
        @ShowroomPhone,
        N'Showroom ô tô đã qua sử dụng TUAN ANH 88 tại Hà Nội. Xe thuộc sở hữu showroom, bán trực tiếp, không qua trung gian.',
        @HaNoiId,
        'ACTIVE'
    );
    SET @ShowroomUserId = SCOPE_IDENTITY();
END

-- 3. Gỡ vai trò SELLER khỏi mọi tài khoản khác và gán duy nhất cho showroom
DELETE FROM dbo.UserRoles
WHERE RoleId = @SellerRoleId AND UserId <> @ShowroomUserId;

IF NOT EXISTS (SELECT 1 FROM dbo.UserRoles WHERE UserId = @ShowroomUserId AND RoleId = @SellerRoleId)
    INSERT INTO dbo.UserRoles (UserId, RoleId) VALUES (@ShowroomUserId, @SellerRoleId);

-- Bảo đảm tài khoản bị gỡ SELLER vẫn còn vai trò CUSTOMER nếu chưa có vai trò nào khác
INSERT INTO dbo.UserRoles (UserId, RoleId)
SELECT u.UserId, r.RoleId
FROM dbo.Users u
JOIN dbo.Roles r ON r.Code = 'CUSTOMER'
WHERE NOT EXISTS (SELECT 1 FROM dbo.UserRoles ur WHERE ur.UserId = u.UserId);

-- 4. Gỡ 4 quyền bán xe khỏi mọi vai trò khác SELLER; bảo đảm SELLER có 4 quyền bán xe + message.use
DELETE rp
FROM dbo.RolePermissions rp
JOIN dbo.Permissions p ON p.PermissionId = rp.PermissionId
WHERE p.Code IN ('car.create', 'car.manage_own', 'appointment.handle', 'transaction.create')
  AND rp.RoleId <> @SellerRoleId;

INSERT INTO dbo.RolePermissions (RoleId, PermissionId)
SELECT @SellerRoleId, p.PermissionId
FROM dbo.Permissions p
WHERE p.Code IN ('car.create', 'car.manage_own', 'appointment.handle', 'transaction.create', 'message.use')
  AND NOT EXISTS (
      SELECT 1 FROM dbo.RolePermissions rp
      WHERE rp.RoleId = @SellerRoleId AND rp.PermissionId = p.PermissionId
  );

-- 5. Ẩn xe không thuộc showroom hoặc ngoài Hà Nội (chưa bán) và hủy lịch hẹn đang mở của các xe đó
UPDATE dbo.Appointments
SET Status = 'CANCELLED',
    CancelReason = N'Website chỉ bán xe của showroom TUAN ANH 88 tại Hà Nội',
    CancelledAt = SYSUTCDATETIME(),
    UpdatedAt = SYSUTCDATETIME()
WHERE Status IN ('PENDING', 'CONFIRMED')
  AND CarId IN (
      SELECT CarId FROM dbo.Cars
      WHERE (SellerId <> @ShowroomUserId OR ProvinceId <> @HaNoiId)
        AND Status <> 'SOLD'
  );

UPDATE dbo.Cars
SET Status = 'HIDDEN',
    HiddenByModerator = 1,
    UpdatedAt = SYSUTCDATETIME()
WHERE (SellerId <> @ShowroomUserId OR ProvinceId <> @HaNoiId)
  AND Status NOT IN ('SOLD', 'HIDDEN');

-- 6. Bổ sung cột Latitude, Longitude cho dbo.Districts nếu chưa có
IF COL_LENGTH('dbo.Districts', 'Latitude') IS NULL
BEGIN
    ALTER TABLE dbo.Districts ADD Latitude DECIMAL(9,6) NULL;
    ALTER TABLE dbo.Districts ADD CONSTRAINT CK_Districts_Lat CHECK (Latitude IS NULL OR Latitude BETWEEN -90 AND 90);
END
IF COL_LENGTH('dbo.Districts', 'Longitude') IS NULL
BEGIN
    ALTER TABLE dbo.Districts ADD Longitude DECIMAL(9,6) NULL;
    ALTER TABLE dbo.Districts ADD CONSTRAINT CK_Districts_Lng CHECK (Longitude IS NULL OR Longitude BETWEEN -180 AND 180);
END

COMMIT TRANSACTION;
GO

-- Chạy khối cập nhật 30 khu vực Hà Nội và tạo chỉ mục/trigger sau khi cột Latitude, Longitude đã được biên dịch
BEGIN TRANSACTION;

DECLARE @HaNoiId2 INT = (SELECT TOP (1) ProvinceId FROM dbo.Provinces WHERE Slug = 'ha-noi');
DECLARE @SellerRoleId2 INT = (SELECT TOP (1) RoleId FROM dbo.Roles WHERE Code = 'SELLER');

DECLARE @HaNoiAreas TABLE (Name NVARCHAR(100), Lat DECIMAL(9,6), Lng DECIMAL(9,6));
INSERT INTO @HaNoiAreas (Name, Lat, Lng) VALUES
        (N'Ba Đình', 21.0340, 105.8140),
        (N'Hoàn Kiếm', 21.0288, 105.8525),
        (N'Đống Đa', 21.0181, 105.8296),
        (N'Hai Bà Trưng', 21.0059, 105.8576),
        (N'Cầu Giấy', 21.0362, 105.7906),
        (N'Thanh Xuân', 20.9937, 105.8137),
        (N'Tây Hồ', 21.0700, 105.8188),
        (N'Long Biên', 21.0465, 105.8886),
        (N'Hoàng Mai', 20.9745, 105.8637),
        (N'Hà Đông', 20.9714, 105.7788),
        (N'Nam Từ Liêm', 21.0123, 105.7650),
        (N'Bắc Từ Liêm', 21.0703, 105.7606),
        (N'Gia Lâm', 21.0280, 105.9480),
        (N'Đông Anh', 21.1380, 105.8490),
        (N'Thanh Trì', 20.9420, 105.8470),
        (N'Sóc Sơn', 21.2570, 105.8490),
        (N'Mê Linh', 21.1800, 105.7200),
        (N'Hoài Đức', 21.0300, 105.7000),
        (N'Đan Phượng', 21.0900, 105.6700),
        (N'Quốc Oai', 20.9900, 105.6400),
        (N'Thạch Thất', 21.0500, 105.5800),
        (N'Phúc Thọ', 21.1100, 105.5800),
        (N'Ba Vì', 21.1990, 105.4230),
        (N'Sơn Tây', 21.1400, 105.5050),
        (N'Chương Mỹ', 20.9000, 105.6600),
        (N'Thanh Oai', 20.8600, 105.7700),
        (N'Thường Tín', 20.8700, 105.8600),
        (N'Phú Xuyên', 20.7400, 105.9100),
        (N'Ứng Hòa', 20.7300, 105.7800),
        (N'Mỹ Đức', 20.6900, 105.7400);

-- Thêm các khu vực còn thiếu của Hà Nội
INSERT INTO dbo.Districts (ProvinceId, Name, Latitude, Longitude)
SELECT @HaNoiId2, a.Name, a.Lat, a.Lng
FROM @HaNoiAreas a
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.Districts d WHERE d.ProvinceId = @HaNoiId2 AND d.Name = a.Name
);

-- Cập nhật tọa độ cho 30 khu vực Hà Nội khớp theo tên
UPDATE d
SET d.Latitude = a.Lat,
    d.Longitude = a.Lng
FROM dbo.Districts d
JOIN @HaNoiAreas a ON a.Name = d.Name
WHERE d.ProvinceId = @HaNoiId2;

-- 7. Tạo chỉ mục duy nhất bảo đảm chỉ 1 tài khoản giữ vai trò SELLER (dùng SQL động theo đúng RoleId)
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_UserRoles_OneShowroom' AND object_id = OBJECT_ID('dbo.UserRoles'))
    DROP INDEX UX_UserRoles_OneShowroom ON dbo.UserRoles;

DECLARE @idxSql NVARCHAR(400) = N'CREATE UNIQUE INDEX UX_UserRoles_OneShowroom ON dbo.UserRoles (RoleId) WHERE RoleId = ' + CAST(@SellerRoleId2 AS NVARCHAR(20)) + N';';
EXEC sp_executesql @idxSql;

COMMIT TRANSACTION;
GO

-- Tạo lại hai trigger ràng buộc ở tầng cơ sở dữ liệu
CREATE OR ALTER TRIGGER dbo.TR_RolePermissions_ShowroomOnly ON dbo.RolePermissions AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted i
        JOIN dbo.Permissions p ON p.PermissionId = i.PermissionId
        JOIN dbo.Roles r ON r.RoleId = i.RoleId
        WHERE p.Code IN ('car.create', 'car.manage_own', 'appointment.handle', 'transaction.create') AND r.Code <> 'SELLER')
        THROW 50002, N'Quyền bán xe chỉ dành cho showroom TUAN ANH 88', 1;
END
GO

CREATE OR ALTER TRIGGER dbo.TR_Cars_ShowroomHaNoiOnly ON dbo.Cars AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF (UPDATE(SellerId) OR UPDATE(ProvinceId)) AND EXISTS (
        SELECT 1 FROM inserted i
        WHERE NOT EXISTS (SELECT 1 FROM dbo.Provinces p WHERE p.ProvinceId = i.ProvinceId AND p.Slug = 'ha-noi')
           OR NOT EXISTS (SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles r ON r.RoleId = ur.RoleId
                          WHERE ur.UserId = i.SellerId AND r.Code = 'SELLER'))
        THROW 50001, N'Chỉ showroom TUAN ANH 88 được bán xe và chỉ bán tại Hà Nội', 1;
END
GO

PRINT N'Đã nâng cấp thành công sang mô hình Showroom TUAN ANH 88 (chỉ bán tại Hà Nội)';
GO
