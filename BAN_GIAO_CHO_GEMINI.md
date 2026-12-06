# BÀN GIAO: SỬA WEB TUAN ANH 88 — CHỈ SHOWROOM BÁN, CHỈ HÀ NỘI

Tệp này dành cho trợ lý làm tiếp (Gemini). Đọc hết trước khi sửa mã.

## 0. Yêu cầu gốc của chủ dự án

1. Web đang lỗi: khách hàng tự biến thành người bán (nút "Trở thành người bán", nút "Đăng tin" cho mọi tài khoản, Admin có thể cấp quyền bán xe cho vai trò Khách hàng).
2. Web mới: **chỉ TUAN ANH 88 bán xe**, không qua trung gian (không môi giới, không đăng tin hộ, không ký gửi).
3. **Chỉ bán ở Hà Nội.**
4. Xuất ra tệp nén (zip) mới.

## 1. Quy tắc nghiệp vụ đã chốt (không đổi)

- Có đúng **một** tài khoản showroom "TUAN ANH 88", giữ vai trò mã `SELLER` (tên hiển thị "Showroom TUAN ANH 88"). Không ai khác được giữ vai trò này.
- Bốn quyền bán xe chỉ thuộc vai trò showroom, **kể cả Admin cũng không có**: `car.create`, `car.manage_own`, `appointment.handle`, `transaction.create`. Vai trò showroom có thêm `message.use` để trả lời tin nhắn khách.
- Admin vẫn có: duyệt tin (`car.moderate`), sửa mọi tin (`car.manage_all`), mọi quyền quản trị khác.
- Mọi xe có `SellerId` = tài khoản showroom và `ProvinceId` = Hà Nội. Mỗi xe **bắt buộc chọn khu vực** (tên quận, huyện cũ của Hà Nội, giữ theo cách đặt tên sẵn có của dự án).
- Đăng ký tài khoản mới luôn là Khách hàng (mã nguồn cũ đã đúng, giữ nguyên).
- Số điện thoại của showroom là hotline công khai, không che ở trang chi tiết xe.
- Giữ nguyên quy trình duyệt tin (nháp → chờ duyệt → đã duyệt ...).

## 2. Đã làm xong (phần máy chủ Node.js)

Kiểm thử tự động: chạy `cd backend && npm install && npm test` → **57/57 đạt**. `npm run lint` còn **1 lỗi có từ trước** ở `frontend/assets/js/components/header.js` dòng 131 (khối `catch` rỗng) — sửa khi làm bước giao diện.

Chưa chạy được trên SQL Server thật (môi trường của em không có SQL Server).

| Tệp | Đã sửa gì |
| --- | --- |
| `backend/src/config/constants.js` | Thêm `SHOWROOM` (`ROLE: 'SELLER'`, `NAME: 'TUAN ANH 88'`), `SHOWROOM_ONLY_PERMISSIONS` (4 quyền bán xe), `SERVICE_AREA` (`PROVINCE_SLUG: 'ha-noi'`, `PROVINCE_NAME: 'Hà Nội'`) |
| `backend/src/services/showroom.service.js` | **Tệp mới.** `showroomId()`, `serviceProvinceId()` (tra theo Slug `ha-noi`, có bộ nhớ đệm 60 giây), `resolveServiceProvince()` (tỉnh khác Hà Nội → lỗi 400), `isShowroom()`, `assertShowroom()`, `publicCarScope(alias)` (đoạn điều kiện SQL: xe thuộc tài khoản showroom và ở Hà Nội), `invalidate()` |
| `backend/src/services/car.service.js` | Thẻ xe có thêm `districtId`, `districtName` (nối bảng `Districts` bí danh `cd`). Tìm kiếm công khai luôn kèm `publicCarScope`. Thêm bộ lọc `districtId`. Trang chi tiết: ẩn xe ngoài phạm vi với khách, tọa độ lấy theo khu vực, hotline không che, có `seller.isShowroom`. So sánh xe có phạm vi. `mapSummary()` trả `{ center, areas }` theo khu vực Hà Nội. Tạo xe gọi `assertShowroom`. Tỉnh luôn ép về Hà Nội. Chuỗi tìm kiếm có tên khu vực |
| `backend/src/controllers/car.controller.js` | `/api/cars/map-summary` trả thẳng `{ center, areas }` |
| `backend/src/validators/car.validator.js` | `provinceId` không bắt buộc (máy chủ tự điền Hà Nội), `districtId` **bắt buộc**; tìm kiếm nhận `districtId` |
| `backend/src/services/user.service.js` | **Xóa** `becomeSeller`. `publicProfile` chỉ trả dữ liệu khi tài khoản là showroom (thêm `phone`, `serviceArea`). Hồ sơ khách: tỉnh (nếu chọn) phải là Hà Nội |
| `backend/src/controllers/user.controller.js` | Xóa `becomeSeller`. Thêm `showroom` (trang showroom). `publicProfile` dùng chung hàm |
| `backend/src/routes/index.js` | **Xóa** `POST /api/users/me/become-seller`. **Thêm** `GET /api/showroom` |
| `backend/src/middleware/pageGuard.js` | Vào `/seller/*` mà không có quyền `car.create` → trang 403 (trước đây chuyển sang trang mời làm người bán) |
| `backend/src/services/auth.service.js` | Thông tin đăng nhập có thêm `isShowroom`. Tiêu đề email đổi sang TUAN ANH 88 |
| `backend/src/services/user-admin.service.js` | Gán vai trò: cấm gán vai trò showroom cho tài khoản khác, cấm gỡ khỏi tài khoản showroom. Phân quyền vai trò: cấm cấp 4 quyền bán xe cho vai trò khác showroom. API danh sách vai trò trả thêm `showroomRole`, `showroomOnlyPermissions` |
| `backend/src/services/catalog.service.js` | `provinces` chỉ còn Hà Nội. Thêm `districts` (khu vực Hà Nội, có `lat`, `lng`, `carCount`) và `serviceArea` (`provinceId`, `name`, `lat`, `lng`). Đếm xe theo hãng có phạm vi |
| `backend/src/services/market.service.js` | Mọi thống kê có phạm vi. `byProvince` **đổi tên thành** `byDistrict` (theo khu vực Hà Nội) |
| `backend/src/services/dashboard.service.js` | `topProvinces` **đổi tên thành** `topDistricts` |
| `backend/src/services/seo.service.js` | Có phạm vi, thẻ tiêu đề và mô tả dùng TUAN ANH 88 và khu vực Hà Nội, thêm trang showroom vào sơ đồ trang |
| `backend/src/services/appointment.service.js` | Danh sách lịch hẹn có `districtName`; câu thông báo đổi "Người bán" → "Showroom TUAN ANH 88" |
| `backend/src/services/transaction.service.js`, `moderation.service.js`, `category.service.js`, `utils/text.js`, `server.js`, `config/env.js` | Đổi chữ hiển thị sang showroom và TUAN ANH 88; chuỗi tìm kiếm có tên khu vực |
| `backend/tests/integration/security.test.js` | Phép kiểm cũ (mong đợi chuyển sang trang mời làm người bán) đổi thành mong đợi 403; thêm phép kiểm API trở thành người bán đã bị gỡ (404) |

### Hợp đồng dữ liệu đã thay đổi (giao diện phải theo)

- `GET /api/showroom` → `{ profile: { id, fullName, avatarUrl, bio, phone, memberSince, provinceName, serviceArea, activeCars, soldCars }, cars: [...], reviews: { items, summary } }`
- `GET /api/cars/map-summary` → `{ center: { name, lat, lng }, areas: [{ districtId, districtName, lat, lng, carCount, minPrice, maxPrice }] }`
- `GET /api/catalog` → thêm `districts: [{ id, name, lat, lng, carCount }]` và `serviceArea: { provinceId, name, lat, lng }`; `provinces` chỉ còn 1 phần tử Hà Nội
- `GET /api/cars?districtId=...` lọc theo khu vực. Thẻ xe có `districtName`
- `GET /api/market/stats` → `byDistrict` thay cho `byProvince`
- `GET /api/admin/dashboard` → `topDistricts` thay cho `topProvinces`
- `POST /api/cars`, `PUT /api/cars/:id` → `districtId` bắt buộc, `provinceId` bỏ trống được
- `GET /api/auth/me` → có thêm `isShowroom`
- Chi tiết xe: `seller.phoneMasked` luôn `false`, có `seller.isShowroom`

## 3. Việc còn lại — làm đúng thứ tự

### Bước 1. Trợ lý hỏi đáp: `backend/src/services/chatbot.service.js`

1. Lời chào: "Mình là trợ lý TUAN ANH 88...". Bỏ ví dụ "làm sao để đăng tin bán xe".
2. Câu hỏi về bán xe (`dang tin|ban xe|dang ban|rao ban|ky gui|moi gioi`): trả lời "Website chỉ bán xe do showroom TUAN ANH 88 trực tiếp sở hữu, không nhận đăng tin, không ký gửi, không qua môi giới." Bỏ liên kết `/seller/car-form.html`.
3. Thêm câu hỏi về địa chỉ, liên hệ (`dia chi|showroom|o dau|lien he|hotline|so dien thoai`) → liên kết `/seller-profile.html` (trang showroom).
4. Bỏ `PROVINCE_ALIASES` và đoạn dò tỉnh. Thay bằng dò khu vực trong `data.districts` (so tên đã bỏ dấu, ví dụ "cau giay") → `filters.districtId`, ghi chú "tại {tên khu vực}, Hà Nội". Chữ "hà nội"/"hn" không thêm bộ lọc.
5. Nếu câu hỏi nhắc nơi ngoài Hà Nội (`sai gon|hcm|tphcm|ho chi minh|da nang|hai phong|can tho|hue|nha trang|vung tau|binh duong|dong nai|quang ninh|ha long|bac ninh`) → trả lời "TUAN ANH 88 hiện chỉ bán và giao xe tại Hà Nội" kèm liên kết `/cars.html`.
6. Các câu còn lại: "Người bán xác nhận" → "Showroom xác nhận"; "trang người bán" → "trang showroom". Kết quả gợi ý xe trả thêm `districtName`.
7. Không đổi `parseBudget` (đã có phép kiểm).

### Bước 2. Cấu trúc cơ sở dữ liệu: `database/02_schema.sql`

1. Bảng `Districts` thêm hai cột và ràng buộc:
```sql
    Latitude     DECIMAL(9,6)      NULL,
    Longitude    DECIMAL(9,6)      NULL,
    CONSTRAINT CK_Districts_Lat CHECK (Latitude IS NULL OR Latitude BETWEEN -90 AND 90),
    CONSTRAINT CK_Districts_Lng CHECK (Longitude IS NULL OR Longitude BETWEEN -180 AND 180)
```
2. Sau `CREATE INDEX IX_UserRoles_Role ...` thêm (vai trò showroom luôn có RoleId = 3 trong dữ liệu nạp sẵn):
```sql
-- Chỉ MỘT tài khoản được giữ vai trò showroom (RoleId 3 = SELLER)
CREATE UNIQUE INDEX UX_UserRoles_OneShowroom ON dbo.UserRoles (RoleId) WHERE RoleId = 3;
GO
```
3. Sau khối tạo bảng `Cars` và chỉ mục của nó, thêm trigger (mỗi `CREATE TRIGGER` phải đứng riêng giữa hai dòng `GO`):
```sql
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
```
4. Sau khối `RolePermissions` thêm trigger:
```sql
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
```
Lưu ý thứ tự: trigger `Cars` tham chiếu `Provinces`, `UserRoles`, `Roles` nên đặt sau khi các bảng đó đã tạo.

### Bước 3. Dữ liệu nạp sẵn: `backend/scripts/seed-data.js`

1. `roles`: SELLER → `name: 'Showroom TUAN ANH 88'`, `description: 'Tài khoản duy nhất được bán xe trên website (chỉ tại Hà Nội)'`. CUSTOMER → mô tả "... đánh giá showroom".
2. `permissions`: nhóm của 4 quyền bán xe đổi thành `'Showroom'`; tên `message.use` → "Nhắn tin giữa khách hàng và showroom"; `review.write` → "Đánh giá showroom sau giao dịch".
3. `rolePermissions`: `ADMIN` = mọi quyền **trừ** 4 quyền bán xe; `SELLER` = 4 quyền bán xe + `message.use`.
4. `provinces`: chỉ giữ Hà Nội (id 1).
5. `districts`: chỉ còn `'ha-noi'`, đổi cấu trúc để có tọa độ, ví dụ `'Cầu Giấy': { lat: 21.0362, lng: 105.7906, wards: ['Cầu Giấy', 'Nghĩa Đô', 'Yên Hòa'] }`. Dùng đúng bảng sau (tọa độ gần đúng tâm khu vực; giữ nguyên phường của 14 khu vực đang có):

| Khu vực | Vĩ độ | Kinh độ | Phường, xã mẫu |
| --- | --- | --- | --- |
| Ba Đình | 21.0340 | 105.8140 | Ba Đình, Ngọc Hà, Giảng Võ |
| Hoàn Kiếm | 21.0288 | 105.8525 | Hoàn Kiếm, Cửa Nam |
| Đống Đa | 21.0181 | 105.8296 | Đống Đa, Kim Liên, Láng |
| Hai Bà Trưng | 21.0059 | 105.8576 | Hai Bà Trưng, Bạch Mai |
| Cầu Giấy | 21.0362 | 105.7906 | Cầu Giấy, Nghĩa Đô, Yên Hòa |
| Thanh Xuân | 20.9937 | 105.8137 | Thanh Xuân, Khương Đình |
| Tây Hồ | 21.0700 | 105.8188 | Tây Hồ, Phú Thượng |
| Long Biên | 21.0465 | 105.8886 | Long Biên, Bồ Đề, Phúc Lợi |
| Hoàng Mai | 20.9745 | 105.8637 | Hoàng Mai, Định Công |
| Hà Đông | 20.9714 | 105.7788 | Hà Đông, Kiến Hưng |
| Nam Từ Liêm | 21.0123 | 105.7650 | Từ Liêm, Xuân Phương |
| Bắc Từ Liêm | 21.0703 | 105.7606 | Đông Ngạc, Thượng Cát |
| Gia Lâm | 21.0280 | 105.9480 | Gia Lâm, Bát Tràng |
| Đông Anh | 21.1380 | 105.8490 | Đông Anh, Phúc Thịnh |
| Thanh Trì | 20.9420 | 105.8470 | Thanh Trì, Ngọc Hồi |
| Sóc Sơn | 21.2570 | 105.8490 | Sóc Sơn, Nội Bài |
| Mê Linh | 21.1800 | 105.7200 | Mê Linh, Quang Minh |
| Hoài Đức | 21.0300 | 105.7000 | Hoài Đức, An Khánh |
| Đan Phượng | 21.0900 | 105.6700 | Đan Phượng |
| Quốc Oai | 20.9900 | 105.6400 | Quốc Oai, Hưng Đạo |
| Thạch Thất | 21.0500 | 105.5800 | Thạch Thất, Hòa Lạc |
| Phúc Thọ | 21.1100 | 105.5800 | Phúc Thọ, Hát Môn |
| Ba Vì | 21.1990 | 105.4230 | Ba Vì, Quảng Oai |
| Sơn Tây | 21.1400 | 105.5050 | Sơn Tây, Tùng Thiện |
| Chương Mỹ | 20.9000 | 105.6600 | Chương Mỹ, Xuân Mai |
| Thanh Oai | 20.8600 | 105.7700 | Thanh Oai, Bình Minh |
| Thường Tín | 20.8700 | 105.8600 | Thường Tín, Chương Dương |
| Phú Xuyên | 20.7400 | 105.9100 | Phú Xuyên, Phượng Dực |
| Ứng Hòa | 20.7300 | 105.7800 | Ứng Hòa, Vân Đình |
| Mỹ Đức | 20.6900 | 105.7400 | Mỹ Đức, Hương Sơn |

6. Thêm tài khoản showroom (luôn được tạo, kể cả khi không nạp dữ liệu mẫu):
```js
const SHOWROOM_DEFAULT_PASSWORD = 'TuanAnh88@2026';
const showroom = { id: 7, email: 'tuananh88@carmarket.vn', fullName: 'TUAN ANH 88', phone: '0900000088',
  bio: 'Showroom ô tô đã qua sử dụng TUAN ANH 88 tại Hà Nội. Xe thuộc sở hữu showroom, bán trực tiếp, không qua trung gian.' };
```
   Số điện thoại `0900000088` là số giữ chỗ, chủ dự án phải đổi sang hotline thật (đăng nhập tài khoản showroom → Hồ sơ). Kiểm tra mật khẩu hợp lệ theo `password()` trong `backend/src/validators/joi.js`.
7. `sampleUsers`: bỏ người id 7 (Nguyễn Văn An), giữ id 8 đến 14, **tất cả** `province: 'ha-noi'`, `roles` chỉ còn `['CUSTOMER']` (riêng id 12 giữ `['CUSTOMER', 'STAFF']`), bỏ `bio` kiểu người bán (id 8, 9). Id 14 đổi lý do khóa thành "Gửi tin nhắn quảng cáo, làm phiền nhiều lần".
8. `cars`: **giữ nguyên thứ tự 40 xe** (ảnh `frontend/assets/img/cars/sample/car-{số thứ tự}-{1..3}.jpg` gắn theo thứ tự). Mọi xe `seller: 7`, `province: 'ha-noi'`. Xe đang ở tỉnh khác đổi khu vực như sau: 3 → Ba Đình, 4 → Thanh Xuân, 5 → Nam Từ Liêm, 6 → Hoài Đức, 8 → Cầu Giấy, 9 → Hà Đông, 10 → Thanh Trì, 11 → Hai Bà Trưng, 13 → Hoàng Mai, 14 → Đông Anh, 15 → Đống Đa, 17 → Long Biên, 18 → Gia Lâm, 20 → Hoàn Kiếm, 21 → Tây Hồ, 23 → Bắc Từ Liêm, 25 → Ba Đình, 26 → Thanh Xuân, 27 → Nam Từ Liêm, 29 → Hoài Đức, 31 → Cầu Giấy, 33 → Hà Đông, 34 → Thanh Trì, 36 → Hai Bà Trưng, 38 → Hoàng Mai, 40 → Đông Anh.
9. Sửa ghi chú xe: xe 5 bỏ "Mazda Đà Nẵng" (ghi "tại hãng Mazda"); xe 13 "Biển số thành phố" → "Biển số Hà Nội"; xe 22 bỏ câu "Tin đăng của tài khoản Admin..." (viết mô tả xe bình thường); xe 28 "Xe đã bán qua Car Market." → "Xe đã bán tại showroom TUAN ANH 88.". Rà thêm mọi chữ "Đà Nẵng", "Sài Gòn", "Hải Phòng", "Car Market".

### Bước 4. Bộ sinh SQL: `backend/scripts/generate-seed-sql.js`, rồi chạy `npm run seed:generate`

1. `buildMaster`: chèn `Districts` có thêm cột `Latitude`, `Longitude` theo cấu trúc mới ở bước 3.
2. `buildAdmins`: sau 6 Admin, chèn tài khoản showroom id 7 (băm mật khẩu bcrypt), `UserRoles (7, 3)`. Đổi tiêu đề tệp 04 thành "6 tài khoản Admin và tài khoản showroom TUAN ANH 88"; in kèm câu kiểm tra.
3. `buildSample`: bỏ đoạn chèn người dùng id 7 (đã ở tệp 04). Mọi chỗ coi id 8, 9, 13 là người bán đổi thành 7: hội thoại 2 (`SellerId` 8 → 7), tin nhắn người gửi 8 → 7, lịch hẹn 4 `CancelledBy` 9 → 7 (lý do "Showroom bận đột xuất..."), thông báo gửi id 8 "Có lịch hẹn xem xe mới" → gửi id 7, thông báo "Nguyễn Văn An vừa nhắn tin" → "Showroom TUAN ANH 88 vừa nhắn tin". Báo cáo `USER` nhắm id 14: lý do "SPAM", mô tả "Tài khoản liên tục gửi tin nhắn quảng cáo". Các câu "Người bán ..." đổi thành "Showroom ...". Mẫu mô tả xe đổi: "Xe thuộc sở hữu showroom TUAN ANH 88, bán trực tiếp không qua trung gian. Xem xe và làm thủ tục tại Hà Nội."
4. Truyền `districtName` vào `buildCarSearchText`.
5. Chạy `cd backend && npm run seed:generate` → sinh lại `database/03`, `04`, `05`. Kiểm tra không còn tỉnh nào khác Hà Nội, không còn `SellerId` khác 7.
6. Xóa `database/07_add_mercedes.sql` (nội dung đã nằm trong 03 và 05; giữ lại sẽ lỗi vì chèn xe người bán id 8).
7. `backend/scripts/db-setup.js`: dòng in cuối thêm "Tài khoản showroom: tuananh88@carmarket.vn, mật khẩu TuanAnh88@2026".

### Bước 5 (khuyên làm). Tệp nâng cấp cho cơ sở dữ liệu đang chạy: `database/08_nang_cap_showroom_ha_noi.sql`

Chỉ dùng khi đã có dữ liệu thật. Có dữ liệu mẫu thì chạy lại `npm run db:setup` cho nhanh. Các bước, làm trong giao dịch, chạy lại nhiều lần không hỏng:
1. Đổi tên, mô tả vai trò SELLER.
2. Chưa có `tuananh88@carmarket.vn` thì tạo (số điện thoại để NULL nếu trùng).
3. Gỡ vai trò SELLER khỏi mọi tài khoản khác; gán SELLER cho showroom.
4. Gỡ 4 quyền bán xe khỏi mọi vai trò khác SELLER; bảo đảm SELLER có 4 quyền đó và `message.use`.
5. Xe không thuộc showroom hoặc không ở Hà Nội và chưa bán → `Status = 'HIDDEN'`, `HiddenByModerator = 1`; hủy lịch hẹn đang chờ hoặc đã xác nhận của các xe đó (lý do "Website chỉ bán xe của showroom TUAN ANH 88 tại Hà Nội").
6. `Districts` thêm `Latitude`, `Longitude` nếu chưa có; thêm 16 khu vực còn thiếu của Hà Nội và cập nhật tọa độ theo bảng ở bước 3 (khớp theo tên).
7. Tạo chỉ mục duy nhất bằng câu lệnh động lấy đúng RoleId của SELLER; tạo hai trigger ở bước 2.

### Bước 6. Giao diện (thư mục `frontend`)

1. `assets/js/components/header.js`: bỏ nút "Đăng tin" với khách; chỉ hiện "Quản lý xe" (dẫn `/seller/cars.html`) khi `user.isSeller`. Menu tài khoản: "Kênh người bán" → "Quản lý showroom". Sửa khối `catch (err) {}` rỗng dòng 131 (thêm chú thích hoặc xử lý) để hết lỗi lint.
2. `assets/js/components/dashboard-layout.js`: bỏ hẳn mục "Bán xe / Trở thành người bán"; nhóm "Kênh người bán" → "Quản lý showroom"; "Tin đăng của tôi" → "Xe của showroom"; "Đăng tin mới" → "Thêm xe"; "Giao dịch bán" giữ.
3. `assets/js/pages/account/profile.js`: xóa toàn bộ khối "Muốn bán xe? / Trở thành người bán" và đoạn gọi `/users/me/become-seller`. Ô tỉnh chỉ còn Hà Nội (lấy từ `catalog.provinces`). Phụ đề: "Thông tin này giúp showroom liên hệ khi bạn đặt lịch xem xe."
4. `assets/js/core/utils.js`: `ROLE_LABELS.SELLER = 'Showroom TUAN ANH 88'`.
5. `assets/js/pages/seller-profile.js` + `seller-profile.html`: thành **trang showroom**, gọi `GET /api/showroom` (không cần `?id=`), hiện tên, giới thiệu, hotline (nút gọi), "Chỉ bán tại Hà Nội", xe đang bán, đánh giá. Tiêu đề "Showroom TUAN ANH 88".
6. `assets/js/pages/car-detail.js`: "Mô tả của người bán" → "Mô tả của showroom"; "Nhắn tin cho người bán" → "Nhắn tin cho showroom"; "chờ người bán xác nhận" → "chờ showroom xác nhận"; nút "Xem trang người bán" → "Xem trang showroom" (`/seller-profile.html`); bỏ dòng "Đăng nhập để xem đầy đủ số điện thoại"; vị trí hiện "{phường}, {khu vực}, Hà Nội"; thêm dòng "Mua trực tiếp từ showroom, không qua trung gian".
7. `assets/js/components/car-card.js`: chỗ ghim vị trí hiện `districtName` (không có thì `provinceName`).
8. `cars.html` + `assets/js/pages/cars.js`: ô "Khu vực" dùng `districtId` với `catalog.districts`, mục đầu "Toàn Hà Nội". Thay `provinceId` bằng `districtId` trong `FILTER_KEYS`, `fillForm`, `readForm`, nhãn bộ lọc, danh sách sự kiện `change`.
9. `index.html` + `assets/js/pages/home.js`: ô tìm kiếm khu vực dùng `districtId`, "Toàn quốc" → "Toàn Hà Nội". Nút trên cùng "Đăng bán xe" → "Showroom" (`/seller-profile.html`). Nhãn biểu tượng bản đồ "Showroom toàn quốc" → "Xe theo khu vực Hà Nội". Đoạn giới thiệu: "Toàn bộ xe thuộc sở hữu showroom TUAN ANH 88, bán trực tiếp tại Hà Nội...". Bốn ô "Vì sao chọn": Xe của chính showroom (không môi giới, không ký gửi); Đặt lịch xem xe (showroom xác nhận); Nhắn tin trực tiếp với showroom; Chỉ bán tại Hà Nội. Khối cuối "Bạn có xe cần bán?" → "Ghé showroom TUAN ANH 88 tại Hà Nội" + nút "Xem trang showroom". Trạng thái trống: bỏ "Hãy là người đầu tiên đăng tin". "tin đăng" → "xe đang bán".
10. `map.html` + `assets/js/pages/map.js`: dùng `{ center, areas }`; bản đồ đặt tâm `center` mức phóng khoảng 11; danh sách bên cạnh "Theo khu vực Hà Nội"; bấm khu vực gọi `/api/cars?districtId=...`; liên kết "Xem tất cả" `/cars.html?districtId=...`; xe chưa ghi khu vực (`districtId` rỗng) dẫn về `/cars.html`. Mô tả trang: "bản đồ Hà Nội".
11. `market.html` + `assets/js/pages/market.js`: `byProvince` → `byDistrict`, tiêu đề "Khu vực ở Hà Nội nhiều xe nhất".
12. `assets/js/pages/admin/index.js`: `topProvinces` → `topDistricts`, tiêu đề "Khu vực ở Hà Nội có nhiều xe nhất".
13. `assets/js/pages/seller/car-form.js`: bỏ ô chọn tỉnh, hiện ô khóa "Hà Nội" và gửi `provinceId = catalog.serviceArea.provinceId`; ô "Khu vực" **bắt buộc**, nạp từ `catalog.districts` (không cần gọi `/catalog/provinces/:id/districts`); kiểm tra trước khi gửi "Vui lòng chọn khu vực ở Hà Nội". Tiêu đề "Thêm xe của showroom".
14. `assets/js/pages/admin/roles.js`: dùng `showroomRole`, `showroomOnlyPermissions` từ API để khóa (disabled) ô 4 quyền bán xe ở mọi vai trò khác showroom, kèm ghi chú "Chỉ dành cho showroom TUAN ANH 88".
15. `assets/js/pages/admin/users.js`: ô vai trò "Showroom" khóa, không cho tích hoặc bỏ tích.
16. `assets/js/components/footer.js`: bỏ cột "Bán xe" (Đăng tin, Quản lý tin); giới thiệu: "Showroom ô tô đã qua sử dụng TUAN ANH 88 — bán trực tiếp, không qua trung gian, chỉ tại Hà Nội."; thêm liên kết "Trang showroom".
17. `assets/js/components/chatbot.js`: gợi ý "Cách đăng tin bán xe" → "Showroom ở đâu?"; "Xe 7 chỗ ở Hà Nội" → "Xe 7 chỗ ở Cầu Giấy".
18. `register.html`, `login.html`: bỏ "đăng tin bán xe", "Tin đăng được kiểm duyệt"; gợi ý số điện thoại: "Để showroom liên hệ khi bạn đặt lịch xem xe". Nút đăng nhập nhanh "Người bán" → "Showroom" dùng `tuananh88@carmarket.vn` / `TuanAnh88@2026`.
19. Các chữ còn lại: `transaction-list.js`, `appointment-list.js`, `account/messages.js`, `account/appointments.js`, `account/transactions.js`, `seller/*.js`, `seller/*.html`, `admin/cars.js`, `admin/transactions.js`, `admin/reviews.js`, `admin/reports.js`: "người bán" → "showroom", "tin đăng" → "xe" khi nói với khách. Tìm nhanh: `grep -rni "người bán\|đăng tin\|becomeSeller\|toàn quốc\|tỉnh, thành" frontend --include=*.js --include=*.html`.

### Bước 7. Tài liệu `README.md`

Bảng tài khoản thử: thay dòng "Người bán an.nguyen@example.com" bằng "Showroom TUAN ANH 88 — tuananh88@carmarket.vn — TuanAnh88@2026 (tài khoản duy nhất được bán xe)". Thêm mục "Mô hình một người bán, chỉ Hà Nội" (khách không thể thành người bán; chặn ở API, dịch vụ, cơ sở dữ liệu). Thêm mục nâng cấp từ bản v4 (bước 5). Bỏ nhắc tệp 07. Mục kiểm thử: số phép kiểm mới.

### Bước 8. Kiểm thử tự động cần thêm (`backend/tests`)

1. Khách hàng gọi `POST /api/cars` → 403.
2. Admin gọi `POST /api/cars` → 403 (Admin không còn quyền bán xe).
3. `assignRoles` gán SELLER cho tài khoản khác → 400; gỡ SELLER khỏi showroom → 400 (giả lập `db` như các phép kiểm sẵn có).
4. `setRolePermissions` cấp `car.create` cho CUSTOMER → 400.
5. `showroom.resolveServiceProvince(2)` → 400; bỏ trống → trả mã Hà Nội.
6. Bộ lọc tìm kiếm luôn có điều kiện phạm vi (`buildSearchWhere` chứa `scope_p.Slug = 'ha-noi'`).

### Bước 9. Kiểm tra cuối và đóng gói

1. `cd backend && npm test` đạt hết; `npm run lint` không lỗi.
2. Trên máy có SQL Server: `npm run db:setup` → thấy 28 bảng, 6 Admin, 40 xe; `npm start`; thử: đăng ký khách mới → không có nút đăng tin, vào `/seller/cars.html` nhận 403; đăng nhập showroom → thêm xe được, bắt buộc chọn khu vực Hà Nội; bộ lọc chỉ có khu vực Hà Nội; bản đồ chỉ Hà Nội; trang chi tiết xe hiện "Showroom TUAN ANH 88".
3. Nén thư mục `car-market` (bỏ `node_modules`, `backend/.env`) thành `car-market-tuananh88-v5.zip`.

## 4. Những điều không được làm

- Không thêm lại bất kỳ đường nào cho khách thành người bán (nút, API, tham số `becomeSeller`).
- Không cấp 4 quyền bán xe cho Admin hay vai trò nào khác vai trò showroom.
- Không đổi thứ tự 40 xe mẫu (ảnh sẽ lệch).
- Không xóa điều kiện `publicCarScope` trong truy vấn công khai.
- Không đưa tỉnh khác Hà Nội trở lại bảng `Provinces`.
