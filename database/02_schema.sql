/* =====================================================================
   CAR MARKET - Bước 2: Tạo 28 bảng (8 nhóm), khóa, ràng buộc và chỉ mục
   - Tên bảng/cột tiếng Anh, kiểu PascalCase
   - NVARCHAR cho tiếng Việt, DECIMAL(18,2) cho tiền, DATETIME2 cho thời gian, BIT cho đúng/sai
   - Thời gian lưu theo giờ UTC (SYSUTCDATETIME), giao diện tự đổi sang giờ Việt Nam
   - Script chạy lại được: bảng cũ bị xóa trước khi tạo lại (MẤT DỮ LIỆU CŨ)
   ===================================================================== */
USE CarMarket;
GO
SET NOCOUNT ON;
GO

/* ---------- Xóa bảng cũ theo thứ tự phụ thuộc ngược ---------- */
DROP TABLE IF EXISTS dbo.ModerationLogs;
DROP TABLE IF EXISTS dbo.AuditLogs;
DROP TABLE IF EXISTS dbo.Notifications;
DROP TABLE IF EXISTS dbo.Reports;
DROP TABLE IF EXISTS dbo.Reviews;
DROP TABLE IF EXISTS dbo.TransactionStatusHistory;
DROP TABLE IF EXISTS dbo.Transactions;
DROP TABLE IF EXISTS dbo.Appointments;
DROP TABLE IF EXISTS dbo.Messages;
DROP TABLE IF EXISTS dbo.Conversations;
DROP TABLE IF EXISTS dbo.Favorites;
DROP TABLE IF EXISTS dbo.CarFeatures;
DROP TABLE IF EXISTS dbo.CarImages;
DROP TABLE IF EXISTS dbo.Cars;
DROP TABLE IF EXISTS dbo.Features;
DROP TABLE IF EXISTS dbo.Transmissions;
DROP TABLE IF EXISTS dbo.FuelTypes;
DROP TABLE IF EXISTS dbo.BodyTypes;
DROP TABLE IF EXISTS dbo.Models;
DROP TABLE IF EXISTS dbo.Brands;
DROP TABLE IF EXISTS dbo.UserRoles;
DROP TABLE IF EXISTS dbo.Users;
DROP TABLE IF EXISTS dbo.Wards;
DROP TABLE IF EXISTS dbo.Districts;
DROP TABLE IF EXISTS dbo.Provinces;
DROP TABLE IF EXISTS dbo.RolePermissions;
DROP TABLE IF EXISTS dbo.Permissions;
DROP TABLE IF EXISTS dbo.Roles;
GO

/* =====================================================================
   NHÓM 1 - TÀI KHOẢN & PHÂN QUYỀN: Roles, Permissions, RolePermissions, Users, UserRoles
   (Users được tạo sau nhóm 3 vì có khóa ngoại tới Provinces)
   ===================================================================== */
CREATE TABLE dbo.Roles (
    RoleId       INT IDENTITY(1,1) NOT NULL,
    Code         VARCHAR(30)       NOT NULL,
    Name         NVARCHAR(100)     NOT NULL,
    Description  NVARCHAR(255)     NULL,
    IsSystem     BIT               NOT NULL CONSTRAINT DF_Roles_IsSystem DEFAULT (1),
    CreatedAt    DATETIME2(3)      NOT NULL CONSTRAINT DF_Roles_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Roles PRIMARY KEY (RoleId),
    CONSTRAINT UQ_Roles_Code UNIQUE (Code),
    CONSTRAINT CK_Roles_Code CHECK (Code NOT LIKE '%[^A-Z_]%' AND LEN(Code) >= 3)
);
GO

CREATE TABLE dbo.Permissions (
    PermissionId INT IDENTITY(1,1) NOT NULL,
    Code         VARCHAR(60)       NOT NULL,
    Name         NVARCHAR(150)     NOT NULL,
    GroupName    NVARCHAR(60)      NOT NULL,
    CONSTRAINT PK_Permissions PRIMARY KEY (PermissionId),
    CONSTRAINT UQ_Permissions_Code UNIQUE (Code),
    CONSTRAINT CK_Permissions_Code CHECK (Code NOT LIKE '%[^a-z_.]%' AND Code LIKE '%_._%')
);
GO

CREATE TABLE dbo.RolePermissions (
    RoleId       INT NOT NULL,
    PermissionId INT NOT NULL,
    CONSTRAINT PK_RolePermissions PRIMARY KEY (RoleId, PermissionId),
    CONSTRAINT FK_RolePermissions_Roles FOREIGN KEY (RoleId) REFERENCES dbo.Roles (RoleId) ON DELETE CASCADE,
    CONSTRAINT FK_RolePermissions_Permissions FOREIGN KEY (PermissionId) REFERENCES dbo.Permissions (PermissionId) ON DELETE CASCADE
);
GO
CREATE INDEX IX_RolePermissions_Permission ON dbo.RolePermissions (PermissionId);
GO
CREATE TRIGGER dbo.TR_RolePermissions_ShowroomOnly ON dbo.RolePermissions AFTER INSERT, UPDATE AS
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

/* =====================================================================
   NHÓM 3 - ĐỊA ĐIỂM: Provinces, Districts, Wards
   Ghi chú: từ 01/07/2025 Việt Nam bỏ cấp huyện. Bảng Districts giữ theo đề cương
   và được dùng như "khu vực" quen gọi; xe chỉ bắt buộc chọn tỉnh/thành phố.
   ===================================================================== */
CREATE TABLE dbo.Provinces (
    ProvinceId   INT IDENTITY(1,1) NOT NULL,
    Name         NVARCHAR(100)     NOT NULL,
    Slug         VARCHAR(100)      NOT NULL,
    UnitType     VARCHAR(10)       NOT NULL,   -- CITY: thành phố trực thuộc trung ương, PROVINCE: tỉnh
    Region       VARCHAR(10)       NOT NULL,   -- NORTH / CENTRAL / SOUTH
    Latitude     DECIMAL(9,6)      NULL,
    Longitude    DECIMAL(9,6)      NULL,
    SortOrder    INT               NOT NULL CONSTRAINT DF_Provinces_SortOrder DEFAULT (0),
    CONSTRAINT PK_Provinces PRIMARY KEY (ProvinceId),
    CONSTRAINT UQ_Provinces_Name UNIQUE (Name),
    CONSTRAINT UQ_Provinces_Slug UNIQUE (Slug),
    CONSTRAINT CK_Provinces_UnitType CHECK (UnitType IN ('CITY', 'PROVINCE')),
    CONSTRAINT CK_Provinces_Region CHECK (Region IN ('NORTH', 'CENTRAL', 'SOUTH')),
    CONSTRAINT CK_Provinces_Lat CHECK (Latitude IS NULL OR Latitude BETWEEN -90 AND 90),
    CONSTRAINT CK_Provinces_Lng CHECK (Longitude IS NULL OR Longitude BETWEEN -180 AND 180)
);
GO

CREATE TABLE dbo.Districts (
    DistrictId   INT IDENTITY(1,1) NOT NULL,
    ProvinceId   INT               NOT NULL,
    Name         NVARCHAR(100)     NOT NULL,
    Latitude     DECIMAL(9,6)      NULL,
    Longitude    DECIMAL(9,6)      NULL,
    CONSTRAINT PK_Districts PRIMARY KEY (DistrictId),
    CONSTRAINT FK_Districts_Provinces FOREIGN KEY (ProvinceId) REFERENCES dbo.Provinces (ProvinceId),
    CONSTRAINT UQ_Districts_Province_Name UNIQUE (ProvinceId, Name),
    -- Khóa phụ phục vụ khóa ngoại kép, đảm bảo khu vực của xe thuộc đúng tỉnh
    CONSTRAINT UQ_Districts_Id_Province UNIQUE (DistrictId, ProvinceId),
    CONSTRAINT CK_Districts_Lat CHECK (Latitude IS NULL OR Latitude BETWEEN -90 AND 90),
    CONSTRAINT CK_Districts_Lng CHECK (Longitude IS NULL OR Longitude BETWEEN -180 AND 180)
);
GO

CREATE TABLE dbo.Wards (
    WardId       INT IDENTITY(1,1) NOT NULL,
    DistrictId   INT               NOT NULL,
    Name         NVARCHAR(100)     NOT NULL,
    CONSTRAINT PK_Wards PRIMARY KEY (WardId),
    CONSTRAINT FK_Wards_Districts FOREIGN KEY (DistrictId) REFERENCES dbo.Districts (DistrictId),
    CONSTRAINT UQ_Wards_District_Name UNIQUE (DistrictId, Name),
    CONSTRAINT UQ_Wards_Id_District UNIQUE (WardId, DistrictId)
);
GO

/* ---------- Users, UserRoles (thuộc nhóm 1) ---------- */
CREATE TABLE dbo.Users (
    UserId                 INT IDENTITY(1,1) NOT NULL,
    Email                  VARCHAR(255)      NOT NULL,
    PasswordHash           VARCHAR(100)      NOT NULL,
    FullName               NVARCHAR(100)     NOT NULL,
    Phone                  VARCHAR(15)       NULL,
    AvatarUrl              NVARCHAR(500)     NULL,
    Bio                    NVARCHAR(500)     NULL,
    ProvinceId             INT               NULL,
    Status                 VARCHAR(10)       NOT NULL CONSTRAINT DF_Users_Status DEFAULT ('ACTIVE'),
    LockReason             NVARCHAR(255)     NULL,
    TokenVersion           INT               NOT NULL CONSTRAINT DF_Users_TokenVersion DEFAULT (0),
    PasswordResetTokenHash CHAR(64)          NULL,
    PasswordResetExpiresAt DATETIME2(3)      NULL,
    LastLoginAt            DATETIME2(3)      NULL,
    CreatedAt              DATETIME2(3)      NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME()),
    UpdatedAt              DATETIME2(3)      NOT NULL CONSTRAINT DF_Users_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Users PRIMARY KEY (UserId),
    CONSTRAINT UQ_Users_Email UNIQUE (Email),
    CONSTRAINT FK_Users_Provinces FOREIGN KEY (ProvinceId) REFERENCES dbo.Provinces (ProvinceId),
    CONSTRAINT CK_Users_Status CHECK (Status IN ('ACTIVE', 'LOCKED')),
    CONSTRAINT CK_Users_Email CHECK (Email LIKE '%_@_%._%' AND Email NOT LIKE '% %'),
    CONSTRAINT CK_Users_Phone CHECK (Phone IS NULL OR (LEN(Phone) BETWEEN 9 AND 15 AND Phone NOT LIKE '%[^0-9+]%')),
    CONSTRAINT CK_Users_LockReason CHECK (Status = 'LOCKED' OR LockReason IS NULL),
    CONSTRAINT CK_Users_TokenVersion CHECK (TokenVersion >= 0)
);
GO
CREATE UNIQUE INDEX UX_Users_Phone ON dbo.Users (Phone) WHERE Phone IS NOT NULL;
CREATE INDEX IX_Users_Status ON dbo.Users (Status, CreatedAt DESC);
CREATE INDEX IX_Users_ResetToken ON dbo.Users (PasswordResetTokenHash) WHERE PasswordResetTokenHash IS NOT NULL;
GO

CREATE TABLE dbo.UserRoles (
    UserId       INT          NOT NULL,
    RoleId       INT          NOT NULL,
    AssignedBy   INT          NULL,
    AssignedAt   DATETIME2(3) NOT NULL CONSTRAINT DF_UserRoles_AssignedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_UserRoles PRIMARY KEY (UserId, RoleId),
    CONSTRAINT FK_UserRoles_Users FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId) ON DELETE CASCADE,
    CONSTRAINT FK_UserRoles_Roles FOREIGN KEY (RoleId) REFERENCES dbo.Roles (RoleId) ON DELETE CASCADE,
    CONSTRAINT FK_UserRoles_AssignedBy FOREIGN KEY (AssignedBy) REFERENCES dbo.Users (UserId)
);
GO
CREATE INDEX IX_UserRoles_Role ON dbo.UserRoles (RoleId);
-- Chỉ MỘT tài khoản được giữ vai trò showroom (RoleId 3 = SELLER)
CREATE UNIQUE INDEX UX_UserRoles_OneShowroom ON dbo.UserRoles (RoleId) WHERE RoleId = 3;
GO

/* =====================================================================
   NHÓM 2 - DANH MỤC XE: Brands, Models, BodyTypes, FuelTypes, Transmissions
   ===================================================================== */
CREATE TABLE dbo.Brands (
    BrandId      INT IDENTITY(1,1) NOT NULL,
    Name         NVARCHAR(100)     NOT NULL,
    Slug         VARCHAR(120)      NOT NULL,
    Country      NVARCHAR(60)      NULL,
    IsActive     BIT               NOT NULL CONSTRAINT DF_Brands_IsActive DEFAULT (1),
    SortOrder    INT               NOT NULL CONSTRAINT DF_Brands_SortOrder DEFAULT (0),
    CreatedAt    DATETIME2(3)      NOT NULL CONSTRAINT DF_Brands_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Brands PRIMARY KEY (BrandId),
    CONSTRAINT UQ_Brands_Name UNIQUE (Name),
    CONSTRAINT UQ_Brands_Slug UNIQUE (Slug),
    CONSTRAINT CK_Brands_Slug CHECK (Slug NOT LIKE '%[^a-z0-9-]%')
);
GO

CREATE TABLE dbo.Models (
    ModelId      INT IDENTITY(1,1) NOT NULL,
    BrandId      INT               NOT NULL,
    Name         NVARCHAR(100)     NOT NULL,
    IsActive     BIT               NOT NULL CONSTRAINT DF_Models_IsActive DEFAULT (1),
    CreatedAt    DATETIME2(3)      NOT NULL CONSTRAINT DF_Models_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Models PRIMARY KEY (ModelId),
    CONSTRAINT FK_Models_Brands FOREIGN KEY (BrandId) REFERENCES dbo.Brands (BrandId),
    CONSTRAINT UQ_Models_Brand_Name UNIQUE (BrandId, Name)
);
GO

CREATE TABLE dbo.BodyTypes (
    BodyTypeId   INT IDENTITY(1,1) NOT NULL,
    Code         VARCHAR(30)       NOT NULL,
    Name         NVARCHAR(60)      NOT NULL,
    IsActive     BIT               NOT NULL CONSTRAINT DF_BodyTypes_IsActive DEFAULT (1),
    SortOrder    INT               NOT NULL CONSTRAINT DF_BodyTypes_SortOrder DEFAULT (0),
    CONSTRAINT PK_BodyTypes PRIMARY KEY (BodyTypeId),
    CONSTRAINT UQ_BodyTypes_Code UNIQUE (Code),
    CONSTRAINT UQ_BodyTypes_Name UNIQUE (Name),
    CONSTRAINT CK_BodyTypes_Code CHECK (Code NOT LIKE '%[^A-Z_]%')
);
GO

CREATE TABLE dbo.FuelTypes (
    FuelTypeId   INT IDENTITY(1,1) NOT NULL,
    Code         VARCHAR(30)       NOT NULL,
    Name         NVARCHAR(60)      NOT NULL,
    IsActive     BIT               NOT NULL CONSTRAINT DF_FuelTypes_IsActive DEFAULT (1),
    SortOrder    INT               NOT NULL CONSTRAINT DF_FuelTypes_SortOrder DEFAULT (0),
    CONSTRAINT PK_FuelTypes PRIMARY KEY (FuelTypeId),
    CONSTRAINT UQ_FuelTypes_Code UNIQUE (Code),
    CONSTRAINT UQ_FuelTypes_Name UNIQUE (Name),
    CONSTRAINT CK_FuelTypes_Code CHECK (Code NOT LIKE '%[^A-Z_]%')
);
GO

CREATE TABLE dbo.Transmissions (
    TransmissionId INT IDENTITY(1,1) NOT NULL,
    Code           VARCHAR(30)       NOT NULL,
    Name           NVARCHAR(60)      NOT NULL,
    IsActive       BIT               NOT NULL CONSTRAINT DF_Transmissions_IsActive DEFAULT (1),
    SortOrder      INT               NOT NULL CONSTRAINT DF_Transmissions_SortOrder DEFAULT (0),
    CONSTRAINT PK_Transmissions PRIMARY KEY (TransmissionId),
    CONSTRAINT UQ_Transmissions_Code UNIQUE (Code),
    CONSTRAINT UQ_Transmissions_Name UNIQUE (Name),
    CONSTRAINT CK_Transmissions_Code CHECK (Code NOT LIKE '%[^A-Z_]%')
);
GO

/* =====================================================================
   NHÓM 4 - THÔNG TIN XE: Features, Cars, CarImages, CarFeatures
   ===================================================================== */
CREATE TABLE dbo.Features (
    FeatureId    INT IDENTITY(1,1) NOT NULL,
    Name         NVARCHAR(100)     NOT NULL,
    GroupName    NVARCHAR(50)      NOT NULL,
    IsActive     BIT               NOT NULL CONSTRAINT DF_Features_IsActive DEFAULT (1),
    SortOrder    INT               NOT NULL CONSTRAINT DF_Features_SortOrder DEFAULT (0),
    CONSTRAINT PK_Features PRIMARY KEY (FeatureId),
    CONSTRAINT UQ_Features_Name UNIQUE (Name)
);
GO

CREATE TABLE dbo.Cars (
    CarId             INT IDENTITY(1,1) NOT NULL,
    SellerId          INT               NOT NULL,
    ModelId           INT               NOT NULL,   -- hãng xe suy ra qua Models.BrandId (đạt 3NF)
    BodyTypeId        INT               NOT NULL,
    FuelTypeId        INT               NOT NULL,
    TransmissionId    INT               NOT NULL,
    Title             NVARCHAR(200)     NOT NULL,
    Version           NVARCHAR(100)     NULL,       -- phiên bản, ví dụ: 1.5G CVT
    ManufactureYear   SMALLINT          NOT NULL,
    Mileage           INT               NOT NULL,   -- số km đã đi
    Price             DECIMAL(18,2)     NOT NULL,   -- giá bán (đồng)
    IsNegotiable      BIT               NOT NULL CONSTRAINT DF_Cars_IsNegotiable DEFAULT (1),
    ExteriorColor     NVARCHAR(50)      NULL,
    InteriorColor     NVARCHAR(50)      NULL,
    Seats             TINYINT           NULL,
    Doors             TINYINT           NULL,
    EngineCapacity    DECIMAL(4,1)      NULL,       -- dung tích động cơ (lít), xe điện để 0
    Origin            VARCHAR(10)       NOT NULL CONSTRAINT DF_Cars_Origin DEFAULT ('DOMESTIC'),
    OwnerCount        TINYINT           NULL,
    Description       NVARCHAR(MAX)     NULL,
    ProvinceId        INT               NOT NULL,
    DistrictId        INT               NULL,
    WardId            INT               NULL,
    AddressLine       NVARCHAR(255)     NULL,
    SearchText        NVARCHAR(600)     NOT NULL CONSTRAINT DF_Cars_SearchText DEFAULT (N''),  -- bản không dấu phục vụ tìm kiếm, do hệ thống tự tính
    Status            VARCHAR(10)       NOT NULL CONSTRAINT DF_Cars_Status DEFAULT ('PENDING'),
    RejectReason      NVARCHAR(500)     NULL,
    HiddenByModerator BIT               NOT NULL CONSTRAINT DF_Cars_HiddenByModerator DEFAULT (0),
    ViewCount         INT               NOT NULL CONSTRAINT DF_Cars_ViewCount DEFAULT (0),
    SubmittedAt       DATETIME2(3)      NULL,
    ApprovedAt        DATETIME2(3)      NULL,
    SoldAt            DATETIME2(3)      NULL,
    CreatedAt         DATETIME2(3)      NOT NULL CONSTRAINT DF_Cars_CreatedAt DEFAULT (SYSUTCDATETIME()),
    UpdatedAt         DATETIME2(3)      NOT NULL CONSTRAINT DF_Cars_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Cars PRIMARY KEY (CarId),
    CONSTRAINT FK_Cars_Users FOREIGN KEY (SellerId) REFERENCES dbo.Users (UserId),
    CONSTRAINT FK_Cars_Models FOREIGN KEY (ModelId) REFERENCES dbo.Models (ModelId),
    CONSTRAINT FK_Cars_BodyTypes FOREIGN KEY (BodyTypeId) REFERENCES dbo.BodyTypes (BodyTypeId),
    CONSTRAINT FK_Cars_FuelTypes FOREIGN KEY (FuelTypeId) REFERENCES dbo.FuelTypes (FuelTypeId),
    CONSTRAINT FK_Cars_Transmissions FOREIGN KEY (TransmissionId) REFERENCES dbo.Transmissions (TransmissionId),
    CONSTRAINT FK_Cars_Provinces FOREIGN KEY (ProvinceId) REFERENCES dbo.Provinces (ProvinceId),
    -- Khóa ngoại kép: khu vực phải thuộc đúng tỉnh, phường/xã phải thuộc đúng khu vực
    CONSTRAINT FK_Cars_Districts FOREIGN KEY (DistrictId, ProvinceId) REFERENCES dbo.Districts (DistrictId, ProvinceId),
    CONSTRAINT FK_Cars_Wards FOREIGN KEY (WardId, DistrictId) REFERENCES dbo.Wards (WardId, DistrictId),
    CONSTRAINT CK_Cars_Status CHECK (Status IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SOLD')),
    CONSTRAINT CK_Cars_Year CHECK (ManufactureYear BETWEEN 1950 AND 2100),
    CONSTRAINT CK_Cars_Mileage CHECK (Mileage BETWEEN 0 AND 2000000),
    CONSTRAINT CK_Cars_Price CHECK (Price > 0 AND Price <= 100000000000),
    CONSTRAINT CK_Cars_Seats CHECK (Seats IS NULL OR Seats BETWEEN 2 AND 50),
    CONSTRAINT CK_Cars_Doors CHECK (Doors IS NULL OR Doors BETWEEN 2 AND 6),
    CONSTRAINT CK_Cars_Engine CHECK (EngineCapacity IS NULL OR EngineCapacity BETWEEN 0 AND 10),
    CONSTRAINT CK_Cars_Origin CHECK (Origin IN ('DOMESTIC', 'IMPORTED')),
    CONSTRAINT CK_Cars_OwnerCount CHECK (OwnerCount IS NULL OR OwnerCount BETWEEN 1 AND 20),
    CONSTRAINT CK_Cars_ViewCount CHECK (ViewCount >= 0),
    CONSTRAINT CK_Cars_WardNeedsDistrict CHECK (WardId IS NULL OR DistrictId IS NOT NULL),
    CONSTRAINT CK_Cars_RejectReason CHECK (Status <> 'REJECTED' OR RejectReason IS NOT NULL),
    CONSTRAINT CK_Cars_SoldAt CHECK (Status <> 'SOLD' OR SoldAt IS NOT NULL)
);
GO
CREATE INDEX IX_Cars_Status_Created ON dbo.Cars (Status, CreatedAt DESC) INCLUDE (Price, ManufactureYear, Mileage, ProvinceId, ModelId);
CREATE INDEX IX_Cars_Status_Price ON dbo.Cars (Status, Price);
CREATE INDEX IX_Cars_Seller ON dbo.Cars (SellerId, Status);
CREATE INDEX IX_Cars_Model ON dbo.Cars (ModelId, Status);
CREATE INDEX IX_Cars_Province ON dbo.Cars (ProvinceId, Status);
GO
CREATE TRIGGER dbo.TR_Cars_ShowroomHaNoiOnly ON dbo.Cars AFTER INSERT, UPDATE AS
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

CREATE TABLE dbo.CarImages (
    ImageId      INT IDENTITY(1,1) NOT NULL,
    CarId        INT               NOT NULL,
    ImageUrl     NVARCHAR(500)     NOT NULL,
    IsPrimary    BIT               NOT NULL CONSTRAINT DF_CarImages_IsPrimary DEFAULT (0),
    SortOrder    INT               NOT NULL CONSTRAINT DF_CarImages_SortOrder DEFAULT (0),
    CreatedAt    DATETIME2(3)      NOT NULL CONSTRAINT DF_CarImages_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_CarImages PRIMARY KEY (ImageId),
    CONSTRAINT FK_CarImages_Cars FOREIGN KEY (CarId) REFERENCES dbo.Cars (CarId) ON DELETE CASCADE,
    CONSTRAINT CK_CarImages_SortOrder CHECK (SortOrder >= 0)
);
GO
CREATE INDEX IX_CarImages_Car ON dbo.CarImages (CarId, SortOrder);
-- Mỗi xe chỉ có tối đa một ảnh đại diện
CREATE UNIQUE INDEX UX_CarImages_Primary ON dbo.CarImages (CarId) WHERE IsPrimary = 1;
GO

CREATE TABLE dbo.CarFeatures (
    CarId        INT NOT NULL,
    FeatureId    INT NOT NULL,
    CONSTRAINT PK_CarFeatures PRIMARY KEY (CarId, FeatureId),
    CONSTRAINT FK_CarFeatures_Cars FOREIGN KEY (CarId) REFERENCES dbo.Cars (CarId) ON DELETE CASCADE,
    CONSTRAINT FK_CarFeatures_Features FOREIGN KEY (FeatureId) REFERENCES dbo.Features (FeatureId)
);
GO
CREATE INDEX IX_CarFeatures_Feature ON dbo.CarFeatures (FeatureId);
GO

/* =====================================================================
   NHÓM 5 - TƯƠNG TÁC: Favorites, Conversations, Messages
   ===================================================================== */
CREATE TABLE dbo.Favorites (
    UserId       INT          NOT NULL,
    CarId        INT          NOT NULL,
    CreatedAt    DATETIME2(3) NOT NULL CONSTRAINT DF_Favorites_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Favorites PRIMARY KEY (UserId, CarId),
    CONSTRAINT FK_Favorites_Users FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId),
    CONSTRAINT FK_Favorites_Cars FOREIGN KEY (CarId) REFERENCES dbo.Cars (CarId) ON DELETE CASCADE
);
GO
CREATE INDEX IX_Favorites_Car ON dbo.Favorites (CarId);
GO

CREATE TABLE dbo.Conversations (
    ConversationId INT IDENTITY(1,1) NOT NULL,
    CarId          INT               NULL,   -- xe được hỏi (ngữ cảnh hội thoại)
    BuyerId        INT               NOT NULL,
    SellerId       INT               NOT NULL,
    CreatedAt      DATETIME2(3)      NOT NULL CONSTRAINT DF_Conversations_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Conversations PRIMARY KEY (ConversationId),
    CONSTRAINT FK_Conversations_Cars FOREIGN KEY (CarId) REFERENCES dbo.Cars (CarId),
    CONSTRAINT FK_Conversations_Buyer FOREIGN KEY (BuyerId) REFERENCES dbo.Users (UserId),
    CONSTRAINT FK_Conversations_Seller FOREIGN KEY (SellerId) REFERENCES dbo.Users (UserId),
    CONSTRAINT CK_Conversations_Participants CHECK (BuyerId <> SellerId)
);
GO
CREATE UNIQUE INDEX UX_Conversations_Car_Buyer ON dbo.Conversations (CarId, BuyerId) WHERE CarId IS NOT NULL;
CREATE INDEX IX_Conversations_Buyer ON dbo.Conversations (BuyerId);
CREATE INDEX IX_Conversations_Seller ON dbo.Conversations (SellerId);
GO

CREATE TABLE dbo.Messages (
    MessageId      BIGINT IDENTITY(1,1) NOT NULL,
    ConversationId INT                  NOT NULL,
    SenderId       INT                  NOT NULL,
    Content        NVARCHAR(2000)       NOT NULL,
    IsRead         BIT                  NOT NULL CONSTRAINT DF_Messages_IsRead DEFAULT (0),
    CreatedAt      DATETIME2(3)         NOT NULL CONSTRAINT DF_Messages_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Messages PRIMARY KEY (MessageId),
    CONSTRAINT FK_Messages_Conversations FOREIGN KEY (ConversationId) REFERENCES dbo.Conversations (ConversationId) ON DELETE CASCADE,
    CONSTRAINT FK_Messages_Sender FOREIGN KEY (SenderId) REFERENCES dbo.Users (UserId),
    CONSTRAINT CK_Messages_Content CHECK (LEN(LTRIM(RTRIM(Content))) > 0)
);
GO
CREATE INDEX IX_Messages_Conversation ON dbo.Messages (ConversationId, MessageId DESC);
CREATE INDEX IX_Messages_Unread ON dbo.Messages (ConversationId, SenderId) WHERE IsRead = 0;
GO

/* =====================================================================
   NHÓM 6 - ĐẶT LỊCH & GIAO DỊCH: Appointments, Transactions, TransactionStatusHistory
   ===================================================================== */
CREATE TABLE dbo.Appointments (
    AppointmentId   INT IDENTITY(1,1) NOT NULL,
    CarId           INT               NOT NULL,
    BuyerId         INT               NOT NULL,
    ScheduledAt     DATETIME2(0)      NOT NULL,
    DurationMinutes SMALLINT          NOT NULL CONSTRAINT DF_Appointments_Duration DEFAULT (60),
    Note            NVARCHAR(500)     NULL,
    Status          VARCHAR(10)       NOT NULL CONSTRAINT DF_Appointments_Status DEFAULT ('PENDING'),
    CancelReason    NVARCHAR(500)     NULL,
    CancelledBy     INT               NULL,
    ConfirmedAt     DATETIME2(3)      NULL,
    CompletedAt     DATETIME2(3)      NULL,
    CancelledAt     DATETIME2(3)      NULL,
    CreatedAt       DATETIME2(3)      NOT NULL CONSTRAINT DF_Appointments_CreatedAt DEFAULT (SYSUTCDATETIME()),
    UpdatedAt       DATETIME2(3)      NOT NULL CONSTRAINT DF_Appointments_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Appointments PRIMARY KEY (AppointmentId),
    CONSTRAINT FK_Appointments_Cars FOREIGN KEY (CarId) REFERENCES dbo.Cars (CarId),
    CONSTRAINT FK_Appointments_Buyer FOREIGN KEY (BuyerId) REFERENCES dbo.Users (UserId),
    CONSTRAINT FK_Appointments_CancelledBy FOREIGN KEY (CancelledBy) REFERENCES dbo.Users (UserId),
    CONSTRAINT CK_Appointments_Status CHECK (Status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED')),
    CONSTRAINT CK_Appointments_Duration CHECK (DurationMinutes BETWEEN 15 AND 240),
    CONSTRAINT CK_Appointments_Cancelled CHECK (Status <> 'CANCELLED' OR CancelledBy IS NOT NULL)
);
GO
CREATE INDEX IX_Appointments_Car_Status ON dbo.Appointments (CarId, Status, ScheduledAt);
CREATE INDEX IX_Appointments_Buyer ON dbo.Appointments (BuyerId, Status, ScheduledAt DESC);
GO

CREATE TABLE dbo.Transactions (
    TransactionId  INT IDENTITY(1,1) NOT NULL,
    CarId          INT               NOT NULL,
    BuyerId        INT               NOT NULL,
    AppointmentId  INT               NULL,
    AgreedPrice    DECIMAL(18,2)     NOT NULL,
    Status         VARCHAR(10)       NOT NULL CONSTRAINT DF_Transactions_Status DEFAULT ('PENDING'),
    Note           NVARCHAR(500)     NULL,
    CreatedAt      DATETIME2(3)      NOT NULL CONSTRAINT DF_Transactions_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CompletedAt    DATETIME2(3)      NULL,
    CancelledAt    DATETIME2(3)      NULL,
    CONSTRAINT PK_Transactions PRIMARY KEY (TransactionId),
    CONSTRAINT FK_Transactions_Cars FOREIGN KEY (CarId) REFERENCES dbo.Cars (CarId),
    CONSTRAINT FK_Transactions_Buyer FOREIGN KEY (BuyerId) REFERENCES dbo.Users (UserId),
    CONSTRAINT FK_Transactions_Appointments FOREIGN KEY (AppointmentId) REFERENCES dbo.Appointments (AppointmentId),
    CONSTRAINT CK_Transactions_Status CHECK (Status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT CK_Transactions_Price CHECK (AgreedPrice > 0),
    CONSTRAINT CK_Transactions_Completed CHECK (Status <> 'COMPLETED' OR CompletedAt IS NOT NULL)
);
GO
-- Một xe chỉ có tối đa một giao dịch đang chờ hoặc đã hoàn thành
CREATE UNIQUE INDEX UX_Transactions_Car_Active ON dbo.Transactions (CarId) WHERE Status IN ('PENDING', 'COMPLETED');
CREATE INDEX IX_Transactions_Buyer ON dbo.Transactions (BuyerId, Status);
CREATE INDEX IX_Transactions_Status ON dbo.Transactions (Status, CreatedAt DESC);
GO

CREATE TABLE dbo.TransactionStatusHistory (
    HistoryId      BIGINT IDENTITY(1,1) NOT NULL,
    TransactionId  INT                  NOT NULL,
    FromStatus     VARCHAR(10)          NULL,
    ToStatus       VARCHAR(10)          NOT NULL,
    ChangedBy      INT                  NULL,
    Note           NVARCHAR(500)        NULL,
    ChangedAt      DATETIME2(3)         NOT NULL CONSTRAINT DF_TSH_ChangedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_TransactionStatusHistory PRIMARY KEY (HistoryId),
    CONSTRAINT FK_TSH_Transactions FOREIGN KEY (TransactionId) REFERENCES dbo.Transactions (TransactionId) ON DELETE CASCADE,
    CONSTRAINT FK_TSH_Users FOREIGN KEY (ChangedBy) REFERENCES dbo.Users (UserId),
    CONSTRAINT CK_TSH_FromStatus CHECK (FromStatus IS NULL OR FromStatus IN ('PENDING', 'COMPLETED', 'CANCELLED')),
    CONSTRAINT CK_TSH_ToStatus CHECK (ToStatus IN ('PENDING', 'COMPLETED', 'CANCELLED'))
);
GO
CREATE INDEX IX_TSH_Transaction ON dbo.TransactionStatusHistory (TransactionId, ChangedAt);
GO

/* =====================================================================
   NHÓM 7 - ĐÁNH GIÁ & BÁO CÁO: Reviews, Reports
   Người đánh giá = người mua của giao dịch; người được đánh giá = người bán của xe (suy ra, không lưu lặp)
   ===================================================================== */
CREATE TABLE dbo.Reviews (
    ReviewId       INT IDENTITY(1,1) NOT NULL,
    TransactionId  INT               NOT NULL,
    Rating         TINYINT           NOT NULL,
    Comment        NVARCHAR(1000)    NULL,
    IsHidden       BIT               NOT NULL CONSTRAINT DF_Reviews_IsHidden DEFAULT (0),
    CreatedAt      DATETIME2(3)      NOT NULL CONSTRAINT DF_Reviews_CreatedAt DEFAULT (SYSUTCDATETIME()),
    UpdatedAt      DATETIME2(3)      NOT NULL CONSTRAINT DF_Reviews_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Reviews PRIMARY KEY (ReviewId),
    CONSTRAINT FK_Reviews_Transactions FOREIGN KEY (TransactionId) REFERENCES dbo.Transactions (TransactionId),
    CONSTRAINT UQ_Reviews_Transaction UNIQUE (TransactionId),
    CONSTRAINT CK_Reviews_Rating CHECK (Rating BETWEEN 1 AND 5)
);
GO

CREATE TABLE dbo.Reports (
    ReportId        INT IDENTITY(1,1) NOT NULL,
    ReporterId      INT               NOT NULL,
    TargetType      VARCHAR(5)        NOT NULL,
    CarId           INT               NULL,
    ReportedUserId  INT               NULL,
    Reason          VARCHAR(20)       NOT NULL,
    Description     NVARCHAR(1000)    NULL,
    Status          VARCHAR(12)       NOT NULL CONSTRAINT DF_Reports_Status DEFAULT ('PENDING'),
    HandledBy       INT               NULL,
    ResolutionNote  NVARCHAR(500)     NULL,
    CreatedAt       DATETIME2(3)      NOT NULL CONSTRAINT DF_Reports_CreatedAt DEFAULT (SYSUTCDATETIME()),
    UpdatedAt       DATETIME2(3)      NOT NULL CONSTRAINT DF_Reports_UpdatedAt DEFAULT (SYSUTCDATETIME()),
    ResolvedAt      DATETIME2(3)      NULL,
    CONSTRAINT PK_Reports PRIMARY KEY (ReportId),
    CONSTRAINT FK_Reports_Reporter FOREIGN KEY (ReporterId) REFERENCES dbo.Users (UserId),
    CONSTRAINT FK_Reports_Cars FOREIGN KEY (CarId) REFERENCES dbo.Cars (CarId),
    CONSTRAINT FK_Reports_ReportedUser FOREIGN KEY (ReportedUserId) REFERENCES dbo.Users (UserId),
    CONSTRAINT FK_Reports_HandledBy FOREIGN KEY (HandledBy) REFERENCES dbo.Users (UserId),
    CONSTRAINT CK_Reports_TargetType CHECK (TargetType IN ('CAR', 'USER')),
    CONSTRAINT CK_Reports_Target CHECK (
        (TargetType = 'CAR'  AND CarId IS NOT NULL AND ReportedUserId IS NULL) OR
        (TargetType = 'USER' AND ReportedUserId IS NOT NULL AND CarId IS NULL)),
    CONSTRAINT CK_Reports_Reason CHECK (Reason IN ('FRAUD', 'WRONG_INFO', 'ALREADY_SOLD', 'DUPLICATE', 'SPAM', 'OFFENSIVE', 'OTHER')),
    CONSTRAINT CK_Reports_Status CHECK (Status IN ('PENDING', 'PROCESSING', 'RESOLVED', 'REJECTED')),
    CONSTRAINT CK_Reports_NotSelf CHECK (ReportedUserId IS NULL OR ReportedUserId <> ReporterId)
);
GO
CREATE INDEX IX_Reports_Status ON dbo.Reports (Status, CreatedAt DESC);
CREATE INDEX IX_Reports_Reporter ON dbo.Reports (ReporterId);
CREATE INDEX IX_Reports_Car ON dbo.Reports (CarId) WHERE CarId IS NOT NULL;
GO

/* =====================================================================
   NHÓM 8 - QUẢN TRỊ & HỆ THỐNG: Notifications, AuditLogs, ModerationLogs
   ===================================================================== */
CREATE TABLE dbo.Notifications (
    NotificationId BIGINT IDENTITY(1,1) NOT NULL,
    UserId         INT                  NOT NULL,
    Type           VARCHAR(40)          NOT NULL,
    Title          NVARCHAR(200)        NOT NULL,
    Content        NVARCHAR(500)        NULL,
    LinkUrl        NVARCHAR(300)        NULL,
    IsRead         BIT                  NOT NULL CONSTRAINT DF_Notifications_IsRead DEFAULT (0),
    CreatedAt      DATETIME2(3)         NOT NULL CONSTRAINT DF_Notifications_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Notifications PRIMARY KEY (NotificationId),
    CONSTRAINT FK_Notifications_Users FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId),
    CONSTRAINT CK_Notifications_Link CHECK (LinkUrl IS NULL OR LinkUrl LIKE '/%')
);
GO
CREATE INDEX IX_Notifications_User ON dbo.Notifications (UserId, IsRead, CreatedAt DESC);
GO

CREATE TABLE dbo.AuditLogs (
    AuditLogId   BIGINT IDENTITY(1,1) NOT NULL,
    UserId       INT                  NULL,
    Action       VARCHAR(60)          NOT NULL,
    EntityType   VARCHAR(40)          NULL,
    EntityId     VARCHAR(40)          NULL,
    Details      NVARCHAR(MAX)        NULL,
    IpAddress    VARCHAR(45)          NULL,
    UserAgent    NVARCHAR(300)        NULL,
    CreatedAt    DATETIME2(3)         NOT NULL CONSTRAINT DF_AuditLogs_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_AuditLogs PRIMARY KEY (AuditLogId),
    CONSTRAINT FK_AuditLogs_Users FOREIGN KEY (UserId) REFERENCES dbo.Users (UserId),
    CONSTRAINT CK_AuditLogs_Details CHECK (Details IS NULL OR ISJSON(Details) = 1)
);
GO
CREATE INDEX IX_AuditLogs_Created ON dbo.AuditLogs (CreatedAt DESC);
CREATE INDEX IX_AuditLogs_User ON dbo.AuditLogs (UserId, CreatedAt DESC);
CREATE INDEX IX_AuditLogs_Action ON dbo.AuditLogs (Action, CreatedAt DESC);
GO

CREATE TABLE dbo.ModerationLogs (
    ModerationLogId BIGINT IDENTITY(1,1) NOT NULL,
    CarId           INT                  NOT NULL,
    ModeratorId     INT                  NOT NULL,
    Action          VARCHAR(10)          NOT NULL,
    FromStatus      VARCHAR(10)          NOT NULL,
    ToStatus        VARCHAR(10)          NOT NULL,
    Reason          NVARCHAR(500)        NULL,
    CreatedAt       DATETIME2(3)         NOT NULL CONSTRAINT DF_ModerationLogs_CreatedAt DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_ModerationLogs PRIMARY KEY (ModerationLogId),
    CONSTRAINT FK_ModerationLogs_Cars FOREIGN KEY (CarId) REFERENCES dbo.Cars (CarId) ON DELETE CASCADE,
    CONSTRAINT FK_ModerationLogs_Users FOREIGN KEY (ModeratorId) REFERENCES dbo.Users (UserId),
    CONSTRAINT CK_ModerationLogs_Action CHECK (Action IN ('APPROVE', 'REJECT', 'HIDE', 'UNHIDE')),
    CONSTRAINT CK_ModerationLogs_From CHECK (FromStatus IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SOLD')),
    CONSTRAINT CK_ModerationLogs_To CHECK (ToStatus IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'HIDDEN', 'SOLD'))
);
GO
CREATE INDEX IX_ModerationLogs_Car ON dbo.ModerationLogs (CarId, CreatedAt DESC);
CREATE INDEX IX_ModerationLogs_Created ON dbo.ModerationLogs (CreatedAt DESC);
GO

/* ---------- Kiểm tra: phải đủ 28 bảng ---------- */
DECLARE @tableCount INT = (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name IN (
    'Users','Roles','Permissions','UserRoles','RolePermissions',
    'Brands','Models','BodyTypes','FuelTypes','Transmissions',
    'Provinces','Districts','Wards',
    'Cars','CarImages','Features','CarFeatures',
    'Favorites','Conversations','Messages',
    'Appointments','Transactions','TransactionStatusHistory',
    'Reviews','Reports',
    'Notifications','AuditLogs','ModerationLogs'));
PRINT N'Số bảng đã tạo: ' + CAST(@tableCount AS NVARCHAR(10)) + N'/28';
IF @tableCount <> 28 RAISERROR (N'Thiếu bảng, hãy kiểm tra lỗi phía trên', 16, 1);
GO
