/* =====================================================================
   TUAN ANH 88 - Bước 4: 6 tài khoản Admin và tài khoản showroom TUAN ANH 88
   File được sinh tự động bởi backend/scripts/generate-seed-sql.js
   ===================================================================== */
USE CarMarket;
GO
SET NOCOUNT ON;
GO
-- Mật khẩu mặc định của 6 tài khoản Admin: CarMarket@2026
-- Tài khoản showroom TUAN ANH 88 (duy nhất được bán xe): tuananh88@carmarket.vn / TuanAnh88@2026
-- Mật khẩu được băm bằng bcrypt (không lưu mật khẩu gốc). Hãy đổi mật khẩu và số hotline sau lần đăng nhập đầu tiên.
-- Muốn đổi tên/email theo thành viên thật: sửa backend/scripts/seed-data.js rồi chạy "npm run seed:generate".
SET IDENTITY_INSERT dbo.Users ON;
INSERT INTO dbo.Users (UserId, Email, PasswordHash, FullName, Phone, Bio, ProvinceId, CreatedAt) VALUES
    (1, 'admin1@carmarket.vn', '$2b$10$CADz4SlcveYjubhwg6oaSuFi6ZYtKNcE.SwthjiIbCNya66Rvjnru', N'Quản trị viên 1', '0900000001', NULL, 1, DATEADD(HOUR, -1440, SYSUTCDATETIME())),
    (2, 'admin2@carmarket.vn', '$2b$10$KnKxW6PAhjHJvytqsG8Rr.WlY0IamMyqScO9IjLrdwMLLTfgDvp2.', N'Quản trị viên 2', '0900000002', NULL, 1, DATEADD(HOUR, -1440, SYSUTCDATETIME())),
    (3, 'admin3@carmarket.vn', '$2b$10$krg21FIn5ZD.0RHgqJbau.A0QpUINBaEtl.RMGyhxsWYZoyRSqtuK', N'Quản trị viên 3', '0900000003', NULL, 1, DATEADD(HOUR, -1440, SYSUTCDATETIME())),
    (4, 'admin4@carmarket.vn', '$2b$10$NXV3.oXnSEUWYAAU3LT8Kus8sGqTHKnARSEi/d/9zn8jHP6KsEE3G', N'Quản trị viên 4', '0900000004', NULL, 1, DATEADD(HOUR, -1440, SYSUTCDATETIME())),
    (5, 'admin5@carmarket.vn', '$2b$10$UGV0ieiaV1CeIhnSOmIAxOy8NMgq1Qgw3/PFIu4zc6.pSbNK8fTXK', N'Quản trị viên 5', '0900000005', NULL, 1, DATEADD(HOUR, -1440, SYSUTCDATETIME())),
    (6, 'admin6@carmarket.vn', '$2b$10$IQtl0GkmY8xsLBcNKUiCt.6S8dsts.AdaASTQTjNPKtRszr3UBCtS', N'Quản trị viên 6', '0900000006', NULL, 1, DATEADD(HOUR, -1440, SYSUTCDATETIME())),
    (7, 'tuananh88@carmarket.vn', '$2b$10$1Bs9nHqIeFh6G8pPQ2bhE.TEAKyMot5hbVyK1XJcG9tf0yxMHTMOu', N'TUAN ANH 88', '0900000088', N'Showroom ô tô đã qua sử dụng TUAN ANH 88 tại Hà Nội. Xe thuộc sở hữu showroom, bán trực tiếp, không qua trung gian.', 1, DATEADD(HOUR, -1440, SYSUTCDATETIME()));
SET IDENTITY_INSERT dbo.Users OFF;
GO
INSERT INTO dbo.UserRoles (UserId, RoleId) VALUES
    (1, 1),
    (2, 1),
    (3, 1),
    (4, 1),
    (5, 1),
    (6, 1),
    (7, 3);
GO
-- Kiểm tra
SELECT u.UserId, u.Email, u.FullName, r.Code AS RoleCode
FROM dbo.Users u
JOIN dbo.UserRoles ur ON ur.UserId = u.UserId
JOIN dbo.Roles r ON r.RoleId = ur.RoleId
WHERE r.Code IN ('ADMIN', 'SELLER')
ORDER BY u.UserId;
GO
PRINT N'Đã tạo 6 tài khoản Admin và tài khoản showroom TUAN ANH 88';
GO
