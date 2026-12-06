# TUAN ANH 88 — Website Showroom Ô tô cũ trực tiếp tại Hà Nội

Đồ án nhóm môn Công nghệ phần mềm. Website bán ô tô đã qua sử dụng trực tiếp của **Showroom TUAN ANH 88 tại Hà Nội** — không qua trung gian, không môi giới, không ký gửi. Khách hàng xem xe, lọc theo khu vực Hà Nội, đặt lịch xem xe và nhắn tin trực tiếp với showroom; quản trị viên duyệt xe và quản lý toàn bộ hệ thống.

- Giao diện: HTML, CSS, JavaScript thuần (không dùng khung giao diện), chạy tốt trên máy tính và điện thoại.
- Máy chủ: Node.js với Express, nói chuyện với giao diện qua giao diện lập trình dạng REST (gọi tắt trong mã là API — các địa chỉ bắt đầu bằng `/api/...`).
- Cơ sở dữ liệu: Microsoft SQL Server, 28 bảng.
- Năm vai trò: Khách (chưa đăng nhập), Khách hàng, Showroom TUAN ANH 88 (duy nhất 1 tài khoản), Nhân viên, Quản trị viên.
- Đủ bốn phiên bản trong đề bài (Version 1 đến Version 4), xem bảng ở cuối tệp này.

---

## Mục lục

1. [Cấu trúc thư mục](#1-cấu-trúc-thư-mục)
2. [Cần cài gì trước](#2-cần-cài-gì-trước)
3. [Cài SQL Server và bật đăng nhập bằng mật khẩu](#3-cài-sql-server-và-bật-đăng-nhập-bằng-mật-khẩu)
4. [Chạy thử trên máy của mình](#4-chạy-thử-trên-máy-của-mình)
5. [Tài khoản đăng nhập thử](#5-tài-khoản-đăng-nhập-thử)
6. [Đổi 6 tài khoản Admin thành tên thật của nhóm](#6-đổi-6-tài-khoản-admin-thành-tên-thật-của-nhóm)
7. [Kiểm thử tự động](#7-kiểm-thử-tự-động)
8. [Đưa mã nguồn lên GitHub và quy ước nhánh](#8-đưa-mã-nguồn-lên-github-và-quy-ước-nhánh)
9. [Đưa lên mạng thật (triển khai)](#9-đưa-lên-mạng-thật-triển-khai)
10. [Sao lưu và phục hồi dữ liệu](#10-sao-lưu-và-phục-hồi-dữ-liệu)
11. [Lỗi thường gặp và cách sửa](#11-lỗi-thường-gặp-và-cách-sửa)
12. [Chức năng theo từng phiên bản](#12-chức-năng-theo-từng-phiên-bản)

---

## 1. Cấu trúc thư mục

```
car-market/
├── backend/                 Máy chủ Node.js
│   ├── src/
│   │   ├── config/          Đọc cấu hình .env, kết nối SQL Server, hằng số quyền
│   │   ├── middleware/      Đăng nhập, phân quyền, chống giả mạo yêu cầu, chặn trang, tải ảnh
│   │   ├── routes/          Danh sách địa chỉ API, mỗi địa chỉ ghi rõ quyền cần có
│   │   ├── controllers/     Nhận yêu cầu, gọi dịch vụ, trả kết quả
│   │   ├── services/        Nghiệp vụ và câu lệnh SQL (luôn dùng tham số, chống chèn mã SQL)
│   │   ├── validators/      Kiểm tra dữ liệu đầu vào bằng thư viện Joi
│   │   ├── sockets/         Nhắn tin và thông báo tức thời bằng Socket.IO
│   │   ├── app.js           Lắp ráp ứng dụng
│   │   └── server.js        Điểm khởi động
│   ├── scripts/             Tạo cơ sở dữ liệu, sinh dữ liệu mẫu, băm mật khẩu, sao lưu
│   ├── tests/               Kiểm thử Jest (đơn vị) và Supertest (tích hợp)
│   ├── uploads/             Ảnh người dùng tải lên khi chạy (không đưa lên GitHub)
│   ├── .env.example         Mẫu cấu hình — sao chép thành .env
│   └── package.json
├── frontend/                Giao diện
│   ├── index.html, cars.html, car-detail.html, ...   Trang công khai
│   ├── account/             Trang của khách hàng (hồ sơ, yêu thích, lịch hẹn, tin nhắn...)
│   ├── seller/              Trang quản lý showroom TUAN ANH 88 (xe, lịch hẹn, giao dịch)
│   ├── admin/               Trang quản trị (thống kê, duyệt tin, tài khoản, phân quyền...)
│   └── assets/              CSS, JavaScript, hình ảnh, phông chữ, thư viện bản đồ Leaflet
├── database/                Các tệp SQL chạy theo thứ tự 01 → 05
├── tests/e2e/               Kiểm thử giao diện bằng Playwright
├── docs/yeu-cau-de-bai.md   Đề bài gốc
├── eslint.config.js         Quy tắc kiểm tra chất lượng mã
└── README.md                Tệp này
```

---

## 2. Cần cài gì trước

Cài theo đúng thứ tự. Mỗi phần mềm chỉ cần cài một lần trên mỗi máy.

| Phần mềm | Phiên bản | Tải ở đâu | Dùng để làm gì |
| --- | --- | --- | --- |
| Node.js | 18.18 trở lên (khuyên dùng bản 22 có chữ LTS) | https://nodejs.org | Chạy máy chủ |
| SQL Server | 2019 hoặc 2022, bản Express hoặc Developer (miễn phí) | https://www.microsoft.com/sql-server/sql-server-downloads | Cơ sở dữ liệu |
| SQL Server Management Studio | Bản mới nhất | https://learn.microsoft.com/sql/ssms/download-sql-server-management-studio-ssms | Xem bảng, chạy lệnh SQL bằng giao diện |
| Git | Bản mới nhất | https://git-scm.com | Đưa mã lên GitHub |
| Visual Studio Code | Bản mới nhất | https://code.visualstudio.com | Mở và sửa mã |

Kiểm tra Node.js đã cài được chưa: mở **Command Prompt** (bấm phím Windows, gõ `cmd`, bấm Enter) rồi gõ:

```
node -v
npm -v
```

Hiện ra số phiên bản (ví dụ `v22.11.0`) là được.

---

## 3. Cài SQL Server và bật đăng nhập bằng mật khẩu

Máy chủ Node.js đăng nhập vào SQL Server bằng tên và mật khẩu (chế độ có tên là **SQL Server Authentication**). Bản cài mặc định thường tắt chế độ này, nên phải bật.

### 3.1. Cài SQL Server

1. Chạy tệp cài SQL Server vừa tải, chọn **Basic** (Cơ bản), bấm **Accept**, bấm **Install**.
2. Cài xong, màn hình hiện **INSTANCE NAME** (tên phiên bản). Bản Express thường là `SQLEXPRESS`. Ghi lại tên này.
3. Cài tiếp SQL Server Management Studio.

### 3.2. Bật đăng nhập bằng mật khẩu và đặt mật khẩu cho tài khoản `sa`

1. Mở **SQL Server Management Studio**. Ô **Server name** điền `localhost\SQLEXPRESS` (hoặc `localhost` nếu cài bản Developer). Ô **Authentication** chọn **Windows Authentication**. Tích ô **Trust server certificate**. Bấm **Connect**.
2. Ở cột bên trái, bấm chuột phải vào dòng trên cùng (tên máy chủ) → chọn **Properties**.
3. Chọn trang **Security** → chọn **SQL Server and Windows Authentication mode** → bấm **OK**.
4. Ở cột bên trái mở **Security** → **Logins** → bấm chuột phải vào **sa** → **Properties**.
5. Trang **General**: gõ mật khẩu mới vào hai ô **Password** và **Confirm password** (ví dụ `MatKhauCuaBan@123`, ghi lại).
6. Trang **Status**: ở mục **Login** chọn **Enabled** → bấm **OK**.

### 3.3. Bật cổng kết nối 1433

1. Bấm phím Windows, gõ `SQL Server Configuration Manager`, mở lên. (Không thấy thì mở thư mục `C:\Windows\SysWOW64` và tìm tệp có tên bắt đầu bằng `SQLServerManager`.)
2. Mở **SQL Server Network Configuration** → **Protocols for SQLEXPRESS**.
3. Bấm chuột phải **TCP/IP** → **Enable**.
4. Bấm đúp **TCP/IP** → thẻ **IP Addresses** → kéo xuống cuối, mục **IPAll**: xóa trống ô **TCP Dynamic Ports**, ô **TCP Port** điền `1433` → bấm **OK**.
5. Bấm vào **SQL Server Services** ở cột trái → bấm chuột phải **SQL Server (SQLEXPRESS)** → **Restart**.

---

## 4. Chạy thử trên máy của mình

### Bước 1. Lấy mã nguồn

- Nếu nhận tệp nén: giải nén ra một thư mục, ví dụ `C:\car-market`.
- Nếu lấy từ GitHub: mở Command Prompt và gõ

```
cd C:\
git clone https://github.com/TEN-TAI-KHOAN/car-market.git
```

### Bước 2. Tạo tệp cấu hình `.env`

1. Mở thư mục `C:\car-market\backend`.
2. Sao chép tệp `.env.example`, dán vào chính thư mục đó, đổi tên bản sao thành `.env` (có dấu chấm ở đầu, không có đuôi gì phía sau).
3. Mở `.env` bằng Visual Studio Code hoặc Notepad, sửa các dòng:

```
DB_SERVER=localhost
DB_PORT=1433
DB_NAME=CarMarket
DB_USER=sa
DB_PASSWORD=MatKhauCuaBan@123
JWT_SECRET=dán-chuỗi-ngẫu-nhiên-ở-bước-4-vào-đây
```

4. Tạo chuỗi bí mật cho dòng `JWT_SECRET` (chuỗi này dùng để ký phiên đăng nhập, ai biết nó có thể giả danh người khác): mở Command Prompt và gõ

```
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Sao chép dòng chữ hiện ra, dán vào sau dấu `=` của `JWT_SECRET`. Lưu tệp.

> Nếu chưa bật được cổng 1433 mà muốn dùng tên phiên bản: điền `DB_INSTANCE=SQLEXPRESS` và bật dịch vụ **SQL Server Browser** trong SQL Server Configuration Manager.

### Bước 3. Cài thư viện

```
cd C:\car-market\backend
npm install
```

Chờ đến khi hiện dòng `added ... packages`.

### Bước 4. Tạo cơ sở dữ liệu và nạp dữ liệu

**Cách 1 — một lệnh (khuyên dùng):**

```
npm run db:setup
```

Thành công sẽ thấy: `Hoàn tất: 28 bảng, 6 tài khoản Admin, ... tin đăng.`

Muốn cơ sở dữ liệu trống (chỉ có danh mục Hà Nội, 6 tài khoản Admin và 1 tài khoản showroom TUAN ANH 88, không có xe mẫu):

```
npm run db:setup:nosample
```

> Cảnh báo: lệnh này **xóa và tạo lại toàn bộ bảng**. Không chạy trên máy chủ đang có dữ liệu thật.

**Cách 2 — bằng SQL Server Management Studio:** mở lần lượt các tệp trong thư mục `database` theo đúng thứ tự `01_create_database.sql`, `02_schema.sql`, `03_seed_master.sql`, `04_seed_admins.sql`, `05_seed_sample.sql`. Mỗi tệp bấm **Execute** (phím F5) rồi mới mở tệp tiếp theo.

Kiểm tra kết nối bất cứ lúc nào bằng:

```
npm run db:check
```

### Bước 5. Chạy web

```
npm start
```

Thấy dòng `Car Market đang chạy tại http://localhost:3000` và `Đã kết nối CarMarket (28 bảng)` thì mở trình duyệt, vào **http://localhost:3000**.

Khi đang sửa mã, dùng `npm run dev` để máy chủ tự khởi động lại mỗi lần lưu tệp. Tắt máy chủ: bấm `Ctrl` + `C` trong cửa sổ Command Prompt.

---

## 5. Tài khoản đăng nhập thử

| Vai trò | Email | Mật khẩu | Ghi chú |
| --- | --- | --- | --- |
| Quản trị viên | `admin1@carmarket.vn` đến `admin6@carmarket.vn` | `CarMarket@2026` | 6 tài khoản của nhóm. Vào được cả trang quản trị lẫn trang người dùng |
| Nhân viên | `khang.vo@carmarket.vn` | `User@12345` | Chỉ có các quyền được cấp (duyệt tin, xử lý báo cáo) |
| Người bán | `an.nguyen@example.com` | `User@12345` | Có sẵn tin đăng, lịch hẹn, giao dịch |
| Khách hàng | `dung.pham@example.com` | `User@12345` | Có sẵn xe yêu thích, lịch hẹn, tin nhắn |
| Tài khoản bị khóa | `tai.bui@example.com` | `User@12345` | Đăng nhập sẽ bị từ chối |

Các tài khoản Nhân viên, Khách hàng và Tài khoản bị khóa chỉ có khi nạp dữ liệu mẫu (tệp `05_seed_sample.sql`); 6 tài khoản Admin và tài khoản Showroom luôn được tạo từ tệp `04_seed_admins.sql`. **Đổi mật khẩu Admin, mật khẩu Showroom và số hotline thật ngay sau lần đăng nhập đầu tiên.**

### Mô hình một người bán (Showroom TUAN ANH 88), chỉ bán tại Hà Nội

- **Không có chức năng biến khách hàng thành người bán:** Đã gỡ bỏ hoàn toàn API `POST /api/users/me/become-seller`, nút đăng tin và nút "Trở thành người bán". Đăng ký mới luôn là `CUSTOMER`.
- **Chặn ba lớp (API, dịch vụ, cơ sở dữ liệu):**
  - **API & giao diện:** Khách hàng và Admin gọi `POST /api/cars` hoặc vào `/seller/*` đều nhận `403`. Bốn quyền bán xe (`car.create`, `car.manage_own`, `appointment.handle`, `transaction.create`) chỉ thuộc vai trò `SELLER` (Showroom TUAN ANH 88).
  - **Dịch vụ:** `showroom.service.js` ép phạm vi tìm kiếm công khai (`publicCarScope`), lọc bản đồ và thống kê chỉ gồm xe của showroom tại Hà Nội (`Slug = 'ha-noi'`); `user-admin.service.js` cấm gán thêm hoặc gỡ vai trò showroom và cấm cấp 4 quyền bán xe cho vai trò khác.
  - **Cơ sở dữ liệu:** Chỉ mục duy nhất `UX_UserRoles_OneShowroom` bảo đảm chỉ có đúng 1 tài khoản showroom; hai trigger `TR_Cars_ShowroomHaNoiOnly` và `TR_RolePermissions_ShowroomOnly` chặn dữ liệu sai phạm vi ngay ở SQL Server.
- **Phạm vi Hà Nội:** Chỉ giữ tỉnh Hà Nội cùng 30 khu vực (quận, huyện cũ) kèm tọa độ bản đồ; khi showroom thêm xe bắt buộc chọn khu vực Hà Nội.

### Nâng cấp từ bản v4 đang chạy

- Nếu chỉ dùng dữ liệu mẫu để chạy thử, chạy lại lệnh `npm run db:setup` trong thư mục `backend` (tạo mới toàn bộ 28 bảng, 6 Admin, 1 Showroom và 40 xe tại Hà Nội).
- Nếu đã có dữ liệu thật từ bản v4 cần giữ lại, chạy tệp `database/08_nang_cap_showroom_ha_noi.sql` trên SQL Server Management Studio (script có thể chạy lại nhiều lần an toàn).

Thử phân quyền theo đúng yêu cầu đề bài:

1. Đăng nhập bằng `dung.pham@example.com`, gõ vào thanh địa chỉ `http://localhost:3000/admin/index.html` → hiện trang **“Bạn không có quyền truy cập”**.
2. Đăng xuất, đăng nhập bằng `admin1@carmarket.vn` → vào được trang quản trị, và vẫn mở được trang `http://localhost:3000/account/favorites.html` của người dùng.

---

## 6. Đổi 6 tài khoản Admin thành tên thật của nhóm

1. Mở tệp `backend/scripts/seed-data.js`, tìm đoạn `const admins = ...`.
2. Thay bằng danh sách thật, ví dụ:

```js
const admins = [
  { id: 1, email: 'nguyenvana@gmail.com', fullName: 'Nguyễn Văn A', phone: '0901111111' },
  { id: 2, email: 'tranthib@gmail.com',   fullName: 'Trần Thị B',   phone: '0902222222' },
  // ... đủ 6 người, mã số id từ 1 đến 6, số điện thoại không được trùng nhau
];
```

3. Muốn đổi mật khẩu mặc định thì sửa dòng `const ADMIN_DEFAULT_PASSWORD = 'CarMarket@2026';`.
4. Sinh lại các tệp SQL rồi nạp lại cơ sở dữ liệu:

```
cd C:\car-market\backend
npm run seed:generate
npm run db:setup
```

Mật khẩu được băm bằng bcrypt trước khi lưu, trong cơ sở dữ liệu không có mật khẩu gốc. Muốn tự băm một mật khẩu để dán tay vào SQL: `npm run hash -- MatKhauMoi@123`.

---

## 7. Kiểm thử tự động

### 7.1. Kiểm thử đơn vị và tích hợp (Jest + Supertest) — không cần SQL Server

```
cd C:\car-market\backend
npm test
```

Gồm 56 phép kiểm, trong đó có:
- Người chưa đăng nhập gọi API quản trị nhận lỗi 401; người dùng thường nhận lỗi 403, kể cả khi cố tự cấp quyền Admin cho mình.
- Admin gọi được API quản trị và dùng được chức năng của người dùng; Nhân viên chỉ làm được phần được cấp.
- Tài khoản bị khóa, phiên đăng nhập cũ sau khi đổi mật khẩu, phiên đăng nhập giả mạo đều bị từ chối.
- Chống giả mạo yêu cầu: gửi biểu mẫu không có mã bảo vệ hoặc mã tự bịa đều bị chặn.
- Chặn trang giao diện ngay từ máy chủ: khách bị chuyển sang trang đăng nhập, người dùng thường nhận trang 403.
- Quy tắc trạng thái tin đăng, kiểm tra trùng giờ hẹn, tìm kiếm không dấu, trợ lý hiểu ngân sách “dưới 500 triệu”.

Xem tỉ lệ mã được kiểm: `npm run test:coverage`.

### 7.2. Kiểm tra chất lượng mã (ESLint)

```
npm run lint
```

### 7.3. Kiểm thử giao diện (Playwright) — cần web đang chạy và có dữ liệu mẫu

Mở cửa sổ Command Prompt thứ nhất chạy `npm start` trong thư mục `backend`. Mở cửa sổ thứ hai:

```
cd C:\car-market\tests\e2e
npm install
npm run install:browsers
npm test
```

Bộ kiểm chạy trên hai cỡ màn hình (máy tính và điện thoại): xem xe, lọc, trang chi tiết, tính trả góp, phân quyền khách hàng và quản trị viên, duyệt tin, không bị cuộn ngang trên điện thoại. Xem báo cáo có ảnh chụp: `npm run report`. Web chạy ở địa chỉ khác thì đặt biến `BASE_URL`, ví dụ `set BASE_URL=https://carmarket.vn` trước khi chạy `npm test`.

### 7.4. Kiểm thử API bằng Postman

Postman cần lấy mã bảo vệ trước khi gửi biểu mẫu:
1. Gửi `GET http://localhost:3000/api/auth/csrf`, sao chép giá trị `data.csrfToken`.
2. Với mọi yêu cầu `POST`, `PUT`, `PATCH`, `DELETE`: thêm tiêu đề `X-CSRF-Token` bằng giá trị vừa sao chép.
3. Gửi `POST /api/auth/login` với nội dung `{"email":"admin1@carmarket.vn","password":"CarMarket@2026"}`. Postman tự giữ cookie đăng nhập cho các yêu cầu sau.

---

## 8. Đưa mã nguồn lên GitHub và quy ước nhánh

Tệp `.gitignore` đã chặn sẵn `node_modules`, tệp `.env` (chứa mật khẩu) và ảnh tải lên. Tệp nén đã có sẵn kho Git với hai nhánh `main` và `develop`.

1. Đăng nhập https://github.com → bấm dấu **+** góc trên bên phải → **New repository** → đặt tên `car-market` → chọn **Private** → **không** tích ô “Add a README file” → bấm **Create repository**.
2. Mở Command Prompt:

```
cd C:\car-market
git status
git remote add origin https://github.com/TEN-TAI-KHOAN/car-market.git
git push -u origin main
git push -u origin develop
```

Nếu `git status` báo lỗi “not a git repository” (thư mục bị mất kho Git khi giải nén), chạy thêm trước bước trên:

```
git init -b main
git add .
git commit -m "Khởi tạo dự án Car Market"
git branch develop
```

3. Trước khi đẩy, gõ `git status` và kiểm tra **không có** dòng `backend/.env`.

Quy ước nhánh của nhóm:

| Nhánh | Dùng để | Ai được gộp vào |
| --- | --- | --- |
| `main` | Bản ổn định, đang chạy thật | Chỉ gộp từ `develop` sau khi kiểm thử đạt |
| `develop` | Bản đang phát triển chung | Gộp từ `feature/*` và `fix/*` qua yêu cầu gộp mã (Pull Request) |
| `feature/ten-chuc-nang` | Làm chức năng mới, ví dụ `feature/so-sanh-xe` | Mỗi người một nhánh |
| `fix/ten-loi` | Sửa lỗi, ví dụ `fix/loc-theo-gia` | |

Cách làm một chức năng mới:

```
git checkout develop
git pull
git checkout -b feature/ten-chuc-nang
(sửa mã)
npm test
git add .
git commit -m "Thêm chức năng ..."
git push -u origin feature/ten-chuc-nang
```

Sau đó lên GitHub bấm **Compare & pull request**, chọn gộp vào `develop`, nhờ một bạn khác xem rồi mới gộp.

---

## 9. Đưa lên mạng thật (triển khai)

Cách đơn giản và chắc nhất: thuê một **máy chủ ảo** (VPS — máy tính đặt ở trung tâm dữ liệu, thuê theo tháng) chạy Windows Server hoặc Ubuntu, cài cả Node.js lẫn SQL Server trên đó, máy chủ Node.js phục vụ luôn phần giao diện.

### 9.1. Trên máy chủ ảo

1. Cài Node.js, SQL Server (làm lại mục 3), Git.
2. Lấy mã: `git clone ...`, vào `backend`, chạy `npm install --omit=dev`.
3. Tạo `.env` như mục 4, sửa thêm:

```
NODE_ENV=production
APP_URL=https://ten-mien-cua-nhom.vn
COOKIE_SECURE=true
TRUST_PROXY=1
```

4. Tạo cơ sở dữ liệu: `npm run db:setup:nosample` (không nạp dữ liệu mẫu). **Đổi ngay mật khẩu 6 tài khoản Admin.**
5. Giữ máy chủ chạy liên tục bằng PM2 (tự khởi động lại khi lỗi hoặc khi máy khởi động lại):

```
npm install -g pm2
pm2 start src/server.js --name car-market
pm2 save
pm2 startup
```

### 9.2. Bật HTTPS (bắt buộc khi chạy thật)

1. Trỏ tên miền về địa chỉ IP của máy chủ ảo (vào trang quản lý tên miền, thêm bản ghi loại **A**).
2. Cài Nginx làm cổng trước, chuyển yêu cầu về cổng 3000. Ví dụ cấu hình trên Ubuntu:

```
server {
    server_name ten-mien-cua-nhom.vn;
    client_max_body_size 60m;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

3. Lấy chứng chỉ HTTPS miễn phí: `sudo apt install certbot python3-certbot-nginx` rồi `sudo certbot --nginx -d ten-mien-cua-nhom.vn`.
4. Mở tường lửa cổng 80 và 443. **Không** mở cổng 1433 của SQL Server ra Internet.

### 9.3. Nếu muốn đặt giao diện trên Vercel hoặc Netlify

Đề bài cho phép giao diện ở Vercel hoặc Netlify, máy chủ ở máy chủ ảo. Khi đó:
- Tải thư mục `frontend` lên Vercel hoặc Netlify.
- Trong `.env` của máy chủ: `SERVE_FRONTEND=false`, `CORS_ORIGINS=https://ten-trang.vercel.app`, `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none`.
- Cấu hình chuyển tiếp `/api`, `/uploads`, `/socket.io` từ Vercel hoặc Netlify về địa chỉ máy chủ ảo (tính năng “rewrites” của Vercel hoặc “redirects” của Netlify).
- Lưu ý: cách này phức tạp hơn và việc chặn trang quản trị ngay từ máy chủ (lớp bảo vệ thứ hai) không còn tác dụng trên Vercel hoặc Netlify; API quản trị vẫn được chặn đầy đủ. Khuyên dùng cách ở mục 9.1.

---

## 10. Sao lưu và phục hồi dữ liệu

- Sao lưu ngay: `npm run db:backup`, hoặc vào trang quản trị → **Tổng quan** → nút **Sao lưu ngay** (chỉ tài khoản có quyền sao lưu mới thấy nút này).
- Sao lưu tự động mỗi ngày: trong `.env` đặt `BACKUP_ENABLED=true`, `BACKUP_DIR=C:\CarMarketBackup` (thư mục nằm trên **máy chạy SQL Server**, phải tạo trước), `BACKUP_KEEP_DAYS=14`. Mặc định chạy lúc 2 giờ sáng.
- Phục hồi: mở tệp `database/06_backup_restore.sql` trong SQL Server Management Studio, bỏ ký hiệu chú thích `/*` và `*/` quanh mục **3. KHÔI PHỤC**, sửa tên tệp sao lưu cho đúng, bôi đen đoạn đó rồi bấm **Execute**. Lệnh này ghi đè toàn bộ dữ liệu hiện tại.

---

## 11. Lỗi thường gặp và cách sửa

| Thông báo | Nguyên nhân | Cách sửa |
| --- | --- | --- |
| `Chưa thể khởi động vì file .env chưa đúng` | Chưa tạo `.env` hoặc `JWT_SECRET` ngắn hơn 32 ký tự | Làm lại Bước 2 mục 4 |
| `Login failed for user 'sa'` | Sai mật khẩu hoặc chưa bật đăng nhập bằng mật khẩu | Làm lại mục 3.2, khởi động lại SQL Server |
| `Failed to connect to localhost:1433` | Chưa bật TCP/IP hoặc chưa đặt cổng 1433 | Làm lại mục 3.3, hoặc điền `DB_INSTANCE=SQLEXPRESS` |
| `self signed certificate` | Chứng chỉ của SQL Server tự ký | Giữ `DB_TRUST_SERVER_CERTIFICATE=true` khi chạy trên máy cá nhân |
| `EADDRINUSE: address already in use :::3000` | Đã có chương trình khác dùng cổng 3000 | Tắt cửa sổ chạy cũ, hoặc đổi `PORT=3001` |
| Bấm gửi biểu mẫu báo “Phiên làm việc đã hết hạn” | Mã bảo vệ chống giả mạo đã cũ | Tải lại trang (phím F5) |
| Đăng nhập xong vẫn bị đăng xuất ngay khi chạy HTTPS | `COOKIE_SECURE` hoặc `TRUST_PROXY` chưa đúng | Đặt `COOKIE_SECURE=true`, `TRUST_PROXY=1` |
| Bị chặn “Bạn thao tác quá nhanh” | Giới hạn số lần đăng nhập, đăng ký để chống dò mật khẩu | Chờ 15 phút |

---

## 12. Chức năng theo từng phiên bản

| Phiên bản | Chức năng | Trang |
| --- | --- | --- |
| Version 1 — Lõi | 28 bảng và 6 tài khoản Admin; đăng ký, đăng nhập, đăng xuất, đổi và khôi phục mật khẩu; phân quyền theo quyền chi tiết; danh sách xe, tìm kiếm không dấu, lọc theo hãng, dòng, giá, năm, số km, nhiên liệu, hộp số, khu vực; sắp xếp, phân trang; chi tiết xe; đăng, sửa, ẩn, đánh dấu đã bán; duyệt tin | `cars.html`, `car-detail.html`, `seller/`, `admin/cars.html` |
| Version 2 — Trải nghiệm | Yêu thích, so sánh tối đa 3 xe, hồ sơ cá nhân, đặt lịch xem xe (chặn xe đã bán, chặn trùng giờ), thông báo, đánh giá người bán sau giao dịch hoàn tất, giao diện điện thoại | `compare.html`, `account/` |
| Version 3 — Nâng cao | Nhắn tin tức thời, tải và sắp xếp ảnh, bảng thống kê có biểu đồ, quản lý giao dịch có lịch sử trạng thái, báo cáo vi phạm, nhật ký hoạt động và nhật ký quản trị | `account/messages.html`, `admin/index.html`, `admin/logs.html` |
| Version 4 — Chuyên nghiệp | Tìm xe trên bản đồ, tính khoản vay có lịch trả nợ, trợ lý hỏi đáp, phân tích giá thị trường, đường dẫn thân thiện `/xe/ten-xe-123` và sơ đồ trang cho công cụ tìm kiếm, sao lưu tự động | `map.html`, `loan.html`, `market.html`, `/sitemap.xml` |

Bảo mật đã có: mật khẩu băm bcrypt; phiên đăng nhập lưu trong cookie mà JavaScript không đọc được; chống giả mạo yêu cầu bằng mã ký số; mọi câu lệnh SQL dùng tham số; kiểm tra dữ liệu đầu vào ở máy chủ; giới hạn số lần thử đăng nhập; kiểm tra đúng loại ảnh khi tải lên; tiêu đề bảo mật cho trình duyệt; khóa tài khoản hoặc đổi quyền có hiệu lực ngay lập tức.
