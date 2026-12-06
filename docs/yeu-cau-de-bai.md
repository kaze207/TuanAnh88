# TỔNG HỢP YÊU CẦU DỰ ÁN: CAR MARKET
**Nền tảng website mua bán ô tô cũ (Đồ án đại học)**

---

## 1. Yêu cầu bắt buộc từ nhóm (Lưu ý ưu tiên)
Đây là các yêu cầu cụ thể cần đảm bảo ngay từ khi thiết kế và triển khai:
* **Phân quyền truy cập một chiều (Admin vs. User):**
  * Tài khoản **Admin** có thể truy cập và sử dụng khu vực website của **User**.
  * Tài khoản **User** thường tuyệt đối **không được phép** truy cập vào khu vực website của **Admin** (phải chặn ở cả giao diện lẫn kiểm tra quyền trên từng API ở Backend).
* **Khởi tạo dữ liệu Admin trong SQL Server:**
  * Tạo sẵn **6 tài khoản có quyền Admin** tương ứng với 6 thành viên trong nhóm ngay trong cơ sở dữ liệu SQL.
* **Bàn giao & Quản lý mã nguồn:**
  * Sau khi hoàn thiện, gửi bản chạy được để thành viên trong nhóm kiểm tra, chạy thử thực tế.
  * Đẩy toàn bộ mã nguồn lên **GitHub** (lưu ý không đẩy file `.env` chứa thông tin mật khẩu/kết nối).

---

## 2. Công nghệ và Kiến trúc hệ thống
Hệ thống áp dụng mô hình **3 tầng**: `Frontend` $\leftrightarrow$ `Backend (HTTP/REST API)` $\leftrightarrow$ `Microsoft SQL Server`. Frontend không kết nối trực tiếp tới Database.

| Thành phần | Công nghệ / Lựa chọn | Ghi chú triển khai |
| :--- | :--- | :--- |
| **Frontend** | HTML, CSS, JavaScript thuần (Vanilla) | Tách CSS/JS theo trang & thành phần; hỗ trợ Responsive (desktop, tablet, mobile). Màu chủ đạo: Navy/xanh đậm, nền trắng/xám; font Inter/Roboto; bo góc 8–12px. |
| **Backend** | Node.js + Express.js | Tổ chức thư mục chuẩn: `config`, `routes`, `controllers`, `services`, `middleware`, `validators`, `utils`. |
| **Database** | Microsoft SQL Server | Quản trị bằng SQL Server Management Studio (SSMS). |
| **Kết nối DB** | Thư viện `mssql` (hoặc driver tương thích) | Không mặc định dùng Prisma nếu chưa xác nhận mức hỗ trợ SQL Server. |
| **Xác thực & Bảo mật** | Session hoặc JWT; `bcrypt`/`Argon2` | Băm mật khẩu; dùng truy vấn tham số hóa chống SQL Injection; kiểm tra quyền ở từng API; chống XSS/CSRF; kiểm soát file upload. |
| **Dịch vụ bổ trợ** | Thư mục máy chủ / Cloudinary; Socket.IO | Lưu trữ hình ảnh xe và hỗ trợ chat realtime (tùy chọn). |
| **Kiểm thử** | Postman, Jest, Supertest, Playwright, ESLint | Kiểm thử API, unit/integration test, kiểm thử giao diện và chất lượng code. |
| **Quản lý mã & Deploy** | Git + GitHub; Vercel/Netlify + VPS Node.js | Quy ước nhánh: `main`, `develop`, `feature/*`, `fix/*`. Dùng HTTPS khi triển khai thực tế. |

---

## 3. Phân quyền và Các module chức năng

### 3.1. Vai trò người dùng (5 vai trò)
Hệ thống dùng mô hình vai trò linh hoạt (một tài khoản có thể vừa mua vừa bán xe), chia làm 3 khu vực giao diện: **Khách hàng**, **Người bán**, **Quản trị viên**.
* **Guest (Khách vãng lai):** Xem trang chủ, danh sách xe, tìm kiếm, lọc, xem chi tiết, đăng ký/đăng nhập.
* **Customer (Khách hàng):** Quản lý hồ sơ, yêu thích xe, đặt lịch xem xe, nhắn tin người bán, đánh giá sau giao dịch.
* **Seller (Người bán):** Đăng bán xe, sửa/ẩn tin của mình, quản lý ảnh, theo dõi lượt quan tâm, xử lý lịch hẹn.
* **Staff (Nhân viên):** Hỗ trợ khách hàng, kiểm tra nội dung và xử lý báo cáo theo quyền được cấp.
* **Admin (Quản trị viên):** Quản lý tài khoản, phân quyền, danh mục, duyệt tin đăng, xử lý báo cáo, xem thống kê (và có quyền vào trang User).

### 3.2. Danh sách 10 module chức năng & Quy tắc nghiệp vụ
1. **Authentication:** Đăng ký, đăng nhập, đăng xuất, đổi mật khẩu, khôi phục mật khẩu.
2. **User Management:** Quản lý hồ sơ, trạng thái tài khoản (`ACTIVE`, `LOCKED`), phân quyền.
3. **Car Management:** Đăng bán, sửa, ẩn, đánh dấu đã bán, quản lý ảnh.
   * *Trạng thái tin đăng:* `DRAFT` $\rightarrow$ `PENDING` $\rightarrow$ `APPROVED` / `REJECTED` $\rightarrow$ `HIDDEN` / `SOLD`.
   * *Quy tắc:* Tin mới tạo phải ở trạng thái chờ duyệt; chỉ chủ tin hoặc người có quyền mới được chỉnh sửa.
4. **Search & Filter:** Tìm theo từ khóa; lọc theo hãng, dòng xe, giá, năm sản xuất, số km, nhiên liệu, hộp số, khu vực; sắp xếp và phân trang.
5. **Favorites:** Thêm và xóa xe yêu thích.
6. **Booking (Đặt lịch xem xe):** Tạo, xác nhận, từ chối, hủy, hoàn thành (`PENDING`, `CONFIRMED`, `CANCELLED`, `COMPLETED`).
   * *Quy tắc:* Không cho đặt lịch với xe đã bán; kiểm tra trùng khung giờ trước khi xác nhận.
7. **Messaging:** Hội thoại giữa người mua và người bán, lưu lịch sử tin nhắn.
8. **Reviews:** Đánh giá người bán (chỉ cho phép khi giao dịch đã hoàn thành hợp lệ).
9. **Reports:** Báo cáo tin đăng hoặc tài khoản vi phạm (`PENDING`, `PROCESSING`, `RESOLVED`, `REJECTED`).
10. **Admin Dashboard:** Thống kê tổng quan, duyệt tin đăng, quản lý danh mục, xử lý báo cáo và ghi nhật ký thao tác quản trị (`AuditLogs`, `ModerationLogs`).

---

## 4. Thiết kế Cơ sở dữ liệu (Microsoft SQL Server)
* **Quy chuẩn:** Tên tiếng Anh thống nhất (`PascalCase` hoặc `snake_case`), chuẩn hóa **3NF**. Dùng `NVARCHAR` cho tiếng Việt, `DECIMAL(18,2)` cho tiền tệ, `DATETIME2` cho thời gian, `BIT` cho đúng/sai. Đầy đủ `PK`, `FK`, `UNIQUE`, `CHECK`, `DEFAULT`, `INDEX`.
* **28 bảng dự kiến chia thành 8 nhóm:**
  1. **Tài khoản & phân quyền:** `Users`, `Roles`, `Permissions`, `UserRoles`, `RolePermissions` *(nạp sẵn 6 tài khoản Admin của nhóm)*.
  2. **Danh mục xe:** `Brands`, `Models`, `BodyTypes`, `FuelTypes`, `Transmissions`.
  3. **Địa điểm:** `Provinces`, `Districts`, `Wards`.
  4. **Thông tin xe:** `Cars`, `CarImages`, `Features`, `CarFeatures`.
  5. **Tương tác:** `Favorites`, `Conversations`, `Messages`.
  6. **Đặt lịch & giao dịch:** `Appointments`, `Transactions`, `TransactionStatusHistory`.
  7. **Đánh giá & báo cáo:** `Reviews`, `Reports`.
  8. **Quản trị & hệ thống:** `Notifications`, `AuditLogs`, `ModerationLogs`.

---

## 5. Lộ trình 10 giai đoạn & Thứ tự ưu tiên phiên bản

### 5.1. Tổng quan 10 giai đoạn
1. **Phân tích nghiệp vụ:** SRS, Use Cases, Business Flow, User Roles.
2. **Thiết kế kiến trúc:** Sơ đồ kiến trúc, chốt công nghệ.
3. **Thiết kế Database:** ERD, lược đồ bảng, khóa và ràng buộc.
4. **Thiết kế UI/UX:** Wireframe/Prototype (Figma), quy chuẩn giao diện.
5. **Phát triển Frontend:** HTML/CSS/JS thuần với dữ liệu mẫu.
6. **Phát triển Backend:** REST API, xác thực, phân quyền, kết nối SQL Server.
7. **Tích hợp hệ thống:** Kết nối Frontend – Backend – SQL Server chạy dữ liệu thật.
8. **Kiểm thử & bảo mật:** Test chức năng, test phân quyền, rà soát lỗ hổng.
9. **Triển khai (Deployment):** Đưa lên môi trường thực tế (Hosting + VPS + SQL Server + HTTPS).
10. **Vận hành & mở rộng:** Giám sát, sao lưu định kỳ (backup/restore) và nâng cấp.

### 5.2. Chia phiên bản phát triển (Khuyến nghị)
| Phiên bản | Phạm vi | Tính năng cần hoàn thiện |
| :--- | :--- | :--- |
| **Version 1 – Core Website** *(Ưu tiên số 1)* | Nền tảng bắt buộc | Database cơ bản (kèm 6 tài khoản Admin), đăng ký/đăng nhập, phân quyền Admin/User, danh sách xe, chi tiết xe, tìm kiếm/lọc, đăng bán, quản lý tin và duyệt tin. |
| **Version 2 – User Experience** | Trải nghiệm người dùng | Yêu thích, so sánh xe, hồ sơ cá nhân, đặt lịch xem xe, thông báo, đánh giá, Responsive hoàn chỉnh. |
| **Version 3 – Advanced System** | Nghiệp vụ nâng cao | Chat realtime, upload ảnh, Dashboard thống kê, quản lý giao dịch, báo cáo vi phạm, lịch sử hoạt động. |
| **Version 4 – Professional** | Mở rộng | Tìm xe theo bản đồ, tính khoản vay, chatbot hỗ trợ, phân tích thị trường, tối ưu SEO, sao lưu tự động. |

---

## 6. Checklist nghiệm thu nhanh cho Version 1 (Bản chạy thử gửi nhóm)
- [ ] Cài đặt SQL Server, tạo Database và các bảng cốt lõi.
- [ ] Tạo sẵn 6 tài khoản Admin của nhóm trong bảng `Users` / `UserRoles`.
- [ ] Hoàn thiện chức năng Đăng ký / Đăng nhập (băm mật khẩu bằng `bcrypt`).
- [ ] Kiểm tra phân quyền: Admin vào được cả trang Admin & User; User bị chặn khi vào trang/API Admin.
- [ ] Hoàn thiện luồng chính: Xem danh sách xe, lọc/tìm kiếm, xem chi tiết, đăng tin bán xe, Admin duyệt tin.
- [ ] Đẩy toàn bộ code lên GitHub (kèm file `.env.example` và `README.md` hướng dẫn chạy thử).