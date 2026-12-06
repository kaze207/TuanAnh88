'use strict';
/**
 * Dữ liệu nguồn để sinh các file SQL nạp sẵn (database/03, 04, 05).
 * Mô hình: chỉ showroom TUAN ANH 88 bán xe, chỉ tại Hà Nội.
 * Sửa dữ liệu ở đây rồi chạy: npm run seed:generate
 */

const roles = [
  { id: 1, code: 'ADMIN', name: 'Quản trị viên', description: 'Toàn quyền quản trị hệ thống, không giữ quyền bán xe' },
  { id: 2, code: 'STAFF', name: 'Nhân viên', description: 'Kiểm duyệt nội dung, hỗ trợ khách hàng và xử lý báo cáo theo quyền được cấp' },
  { id: 3, code: 'SELLER', name: 'Showroom TUAN ANH 88', description: 'Tài khoản duy nhất được bán xe trên website (chỉ tại Hà Nội)' },
  { id: 4, code: 'CUSTOMER', name: 'Khách hàng', description: 'Lưu xe yêu thích, đặt lịch xem xe, nhắn tin và đánh giá showroom' },
];

const permissions = [
  // Khách hàng
  ['favorite.use', 'Lưu và bỏ lưu xe yêu thích', 'Khách hàng'],
  ['appointment.book', 'Đặt lịch xem xe', 'Khách hàng'],
  ['message.use', 'Nhắn tin giữa khách hàng và showroom', 'Khách hàng'],
  ['review.write', 'Đánh giá showroom sau giao dịch', 'Khách hàng'],
  ['report.write', 'Gửi báo cáo vi phạm', 'Khách hàng'],
  // Showroom
  ['car.create', 'Đăng tin bán xe', 'Showroom'],
  ['car.manage_own', 'Sửa, ẩn, đánh dấu đã bán tin của mình', 'Showroom'],
  ['appointment.handle', 'Xác nhận, từ chối, hoàn thành lịch hẹn xem xe', 'Showroom'],
  ['transaction.create', 'Tạo giao dịch bán xe', 'Showroom'],
  // Quản trị
  ['admin.access', 'Vào khu vực quản trị', 'Quản trị'],
  ['dashboard.view', 'Xem bảng thống kê', 'Quản trị'],
  ['car.moderate', 'Duyệt, từ chối, ẩn tin đăng', 'Quản trị'],
  ['car.manage_all', 'Sửa mọi tin đăng', 'Quản trị'],
  ['category.manage', 'Quản lý danh mục xe', 'Quản trị'],
  ['user.view', 'Xem danh sách tài khoản', 'Quản trị'],
  ['user.manage', 'Khóa và mở khóa tài khoản', 'Quản trị'],
  ['role.assign', 'Gán vai trò và phân quyền', 'Quản trị'],
  ['report.view', 'Xem báo cáo vi phạm', 'Quản trị'],
  ['report.process', 'Xử lý báo cáo vi phạm', 'Quản trị'],
  ['review.moderate', 'Ẩn hoặc hiện đánh giá', 'Quản trị'],
  ['transaction.view', 'Xem giao dịch', 'Quản trị'],
  ['transaction.manage', 'Hủy giao dịch đang chờ', 'Quản trị'],
  ['log.view', 'Xem nhật ký hệ thống', 'Quản trị'],
  ['system.backup', 'Sao lưu cơ sở dữ liệu', 'Quản trị'],
].map(([code, name, group], i) => ({ id: i + 1, code, name, group }));

const customerPerms = ['favorite.use', 'appointment.book', 'message.use', 'review.write', 'report.write'];
const sellerPerms = ['car.create', 'car.manage_own', 'appointment.handle', 'transaction.create'];
const staffPerms = ['admin.access', 'dashboard.view', 'car.moderate', 'user.view', 'report.view', 'report.process', 'review.moderate', 'transaction.view'];
const rolePermissions = {
  ADMIN: permissions.map((p) => p.code).filter((code) => !sellerPerms.includes(code)),
  STAFF: staffPerms,
  SELLER: [...sellerPerms, 'message.use'],
  CUSTOMER: customerPerms,
};

// Chỉ bán tại Hà Nội
const provinces = [
  ['Hà Nội', 'ha-noi', 'CITY', 'NORTH', 21.0285, 105.8542, 1],
].map(([name, slug, unitType, region, lat, lng, sort], i) => ({ id: i + 1, name, slug, unitType, region, lat, lng, sort }));

// 30 khu vực (tên quận, huyện cũ của Hà Nội), kèm tọa độ gần đúng tâm khu vực và phường, xã mẫu
const districts = {
  'ha-noi': {
    'Ba Đình': { lat: 21.0340, lng: 105.8140, wards: ['Ba Đình', 'Ngọc Hà', 'Giảng Võ'] },
    'Hoàn Kiếm': { lat: 21.0288, lng: 105.8525, wards: ['Hoàn Kiếm', 'Cửa Nam'] },
    'Đống Đa': { lat: 21.0181, lng: 105.8296, wards: ['Đống Đa', 'Kim Liên', 'Láng'] },
    'Hai Bà Trưng': { lat: 21.0059, lng: 105.8576, wards: ['Hai Bà Trưng', 'Bạch Mai'] },
    'Cầu Giấy': { lat: 21.0362, lng: 105.7906, wards: ['Cầu Giấy', 'Nghĩa Đô', 'Yên Hòa'] },
    'Thanh Xuân': { lat: 20.9937, lng: 105.8137, wards: ['Thanh Xuân', 'Khương Đình'] },
    'Tây Hồ': { lat: 21.0700, lng: 105.8188, wards: ['Tây Hồ', 'Phú Thượng'] },
    'Long Biên': { lat: 21.0465, lng: 105.8886, wards: ['Long Biên', 'Bồ Đề', 'Phúc Lợi'] },
    'Hoàng Mai': { lat: 20.9745, lng: 105.8637, wards: ['Hoàng Mai', 'Định Công'] },
    'Hà Đông': { lat: 20.9714, lng: 105.7788, wards: ['Hà Đông', 'Kiến Hưng'] },
    'Nam Từ Liêm': { lat: 21.0123, lng: 105.7650, wards: ['Từ Liêm', 'Xuân Phương'] },
    'Bắc Từ Liêm': { lat: 21.0703, lng: 105.7606, wards: ['Đông Ngạc', 'Thượng Cát'] },
    'Gia Lâm': { lat: 21.0280, lng: 105.9480, wards: ['Gia Lâm', 'Bát Tràng'] },
    'Đông Anh': { lat: 21.1380, lng: 105.8490, wards: ['Đông Anh', 'Phúc Thịnh'] },
    'Thanh Trì': { lat: 20.9420, lng: 105.8470, wards: ['Thanh Trì', 'Ngọc Hồi'] },
    'Sóc Sơn': { lat: 21.2570, lng: 105.8490, wards: ['Sóc Sơn', 'Nội Bài'] },
    'Mê Linh': { lat: 21.1800, lng: 105.7200, wards: ['Mê Linh', 'Quang Minh'] },
    'Hoài Đức': { lat: 21.0300, lng: 105.7000, wards: ['Hoài Đức', 'An Khánh'] },
    'Đan Phượng': { lat: 21.0900, lng: 105.6700, wards: ['Đan Phượng'] },
    'Quốc Oai': { lat: 20.9900, lng: 105.6400, wards: ['Quốc Oai', 'Hưng Đạo'] },
    'Thạch Thất': { lat: 21.0500, lng: 105.5800, wards: ['Thạch Thất', 'Hòa Lạc'] },
    'Phúc Thọ': { lat: 21.1100, lng: 105.5800, wards: ['Phúc Thọ', 'Hát Môn'] },
    'Ba Vì': { lat: 21.1990, lng: 105.4230, wards: ['Ba Vì', 'Quảng Oai'] },
    'Sơn Tây': { lat: 21.1400, lng: 105.5050, wards: ['Sơn Tây', 'Tùng Thiện'] },
    'Chương Mỹ': { lat: 20.9000, lng: 105.6600, wards: ['Chương Mỹ', 'Xuân Mai'] },
    'Thanh Oai': { lat: 20.8600, lng: 105.7700, wards: ['Thanh Oai', 'Bình Minh'] },
    'Thường Tín': { lat: 20.8700, lng: 105.8600, wards: ['Thường Tín', 'Chương Dương'] },
    'Phú Xuyên': { lat: 20.7400, lng: 105.9100, wards: ['Phú Xuyên', 'Phượng Dực'] },
    'Ứng Hòa': { lat: 20.7300, lng: 105.7800, wards: ['Ứng Hòa', 'Vân Đình'] },
    'Mỹ Đức': { lat: 20.6900, lng: 105.7400, wards: ['Mỹ Đức', 'Hương Sơn'] },
  },
};

const brands = [
  ['Toyota', 'toyota', 'Nhật Bản', ['Vios', 'Corolla Cross', 'Camry', 'Fortuner', 'Innova', 'Yaris', 'Veloz Cross', 'Hilux', 'Land Cruiser']],
  ['Honda', 'honda', 'Nhật Bản', ['City', 'Civic', 'CR-V', 'HR-V', 'Accord', 'BR-V']],
  ['Hyundai', 'hyundai', 'Hàn Quốc', ['Accent', 'Grand i10', 'Elantra', 'Tucson', 'Santa Fe', 'Creta', 'Stargazer']],
  ['Kia', 'kia', 'Hàn Quốc', ['Morning', 'Seltos', 'Sonet', 'K3', 'Sorento', 'Carnival', 'Carens']],
  ['Mazda', 'mazda', 'Nhật Bản', ['Mazda2', 'Mazda3', 'Mazda6', 'CX-3', 'CX-5', 'CX-8', 'BT-50']],
  ['Mitsubishi', 'mitsubishi', 'Nhật Bản', ['Xpander', 'Attrage', 'Outlander', 'Pajero Sport', 'Triton']],
  ['Ford', 'ford', 'Mỹ', ['Ranger', 'Everest', 'Territory', 'EcoSport', 'Transit']],
  ['VinFast', 'vinfast', 'Việt Nam', ['VF 3', 'VF 5', 'VF 6', 'VF 7', 'VF 8', 'VF 9', 'Fadil', 'Lux A2.0', 'Lux SA2.0']],
  ['Mercedes-Benz', 'mercedes-benz', 'Đức', ['C-Class', 'E-Class', 'GLC', 'S-Class', 'GLE', 'GLS', 'G-Class', 'Maybach S-Class', 'CLA', 'EQS']],
  ['BMW', 'bmw', 'Đức', ['3 Series', '5 Series', 'X3', 'X5']],
  ['Nissan', 'nissan', 'Nhật Bản', ['Almera', 'Navara', 'Terra', 'Kicks']],
  ['Suzuki', 'suzuki', 'Nhật Bản', ['Ertiga', 'XL7', 'Swift', 'Ciaz']],
  ['Peugeot', 'peugeot', 'Pháp', ['2008', '3008', '5008']],
  ['Lexus', 'lexus', 'Nhật Bản', ['ES', 'NX', 'RX', 'LX']],
  ['Audi', 'audi', 'Đức', ['A4', 'A6', 'Q5', 'Q7']],
  ['Chevrolet', 'chevrolet', 'Mỹ', ['Spark', 'Cruze', 'Colorado']],
  ['Subaru', 'subaru', 'Nhật Bản', ['Forester', 'Outback']],
  ['Isuzu', 'isuzu', 'Nhật Bản', ['D-Max', 'mu-X']],
  ['MG', 'mg', 'Anh', ['MG5', 'ZS', 'HS']],
  ['BYD', 'byd', 'Trung Quốc', ['Atto 3', 'Seal', 'Dolphin']],
];

const bodyTypes = [
  ['SEDAN', 'Sedan'], ['SUV', 'SUV gầm cao'], ['CROSSOVER', 'Crossover'], ['HATCHBACK', 'Hatchback'],
  ['MPV', 'MPV đa dụng'], ['PICKUP', 'Bán tải'], ['COUPE', 'Coupe'], ['CONVERTIBLE', 'Mui trần'], ['VAN', 'Xe khách cỡ nhỏ'],
];
const fuelTypes = [['GASOLINE', 'Xăng'], ['DIESEL', 'Dầu diesel'], ['HYBRID', 'Hybrid xăng điện'], ['ELECTRIC', 'Điện']];
const transmissions = [['AUTOMATIC', 'Số tự động'], ['MANUAL', 'Số sàn'], ['CVT', 'Vô cấp CVT'], ['DCT', 'Ly hợp kép DCT']];

const features = [
  ['Túi khí', 'An toàn'], ['Phanh chống bó cứng', 'An toàn'], ['Cân bằng điện tử', 'An toàn'], ['Camera lùi', 'An toàn'],
  ['Cảm biến lùi', 'An toàn'], ['Camera 360 độ', 'An toàn'], ['Cảnh báo điểm mù', 'An toàn'], ['Hỗ trợ giữ làn', 'An toàn'],
  ['Ga tự động thích ứng', 'An toàn'], ['Cảnh báo áp suất lốp', 'An toàn'],
  ['Điều hòa tự động', 'Tiện nghi'], ['Cửa gió hàng ghế sau', 'Tiện nghi'], ['Ghế da', 'Tiện nghi'], ['Ghế lái chỉnh điện', 'Tiện nghi'],
  ['Cửa sổ trời', 'Tiện nghi'], ['Khởi động bằng nút bấm', 'Tiện nghi'], ['Chìa khóa thông minh', 'Tiện nghi'], ['Cốp điện', 'Tiện nghi'],
  ['Sạc không dây', 'Tiện nghi'],
  ['Màn hình cảm ứng', 'Công nghệ'], ['Kết nối Apple CarPlay và Android Auto', 'Công nghệ'], ['Định vị dẫn đường', 'Công nghệ'],
  ['Âm thanh cao cấp', 'Công nghệ'], ['Hiển thị thông tin trên kính lái', 'Công nghệ'],
  ['Đèn pha LED', 'Ngoại thất'], ['Mâm hợp kim', 'Ngoại thất'], ['Gương gập điện', 'Ngoại thất'], ['Cảm biến mưa', 'Ngoại thất'],
  ['Đèn pha tự động', 'Ngoại thất'],
];

const ADMIN_DEFAULT_PASSWORD = 'CarMarket@2026';
const SHOWROOM_DEFAULT_PASSWORD = 'TuanAnh88@2026';
const SAMPLE_USER_PASSWORD = 'User@12345';

// 6 tài khoản Admin của nhóm (đổi tên, email theo thành viên thật rồi chạy lại npm run seed:generate)
const admins = [1, 2, 3, 4, 5, 6].map((n) => ({
  id: n,
  email: `admin${n}@carmarket.vn`,
  fullName: `Quản trị viên ${n}`,
  phone: `090000000${n}`,
}));

// Tài khoản showroom duy nhất (luôn được tạo kể cả khi chạy --no-sample)
const showroom = {
  id: 7,
  email: 'tuananh88@carmarket.vn',
  fullName: 'TUAN ANH 88',
  phone: '0900000088',
  bio: 'Showroom ô tô đã qua sử dụng TUAN ANH 88 tại Hà Nội. Xe thuộc sở hữu showroom, bán trực tiếp, không qua trung gian.',
};

// Người dùng mẫu (mã số bắt đầu từ 8, tất cả ở Hà Nội, không ai giữ vai trò SELLER)
const sampleUsers = [
  { id: 8, email: 'binh.tran@example.com', fullName: 'Trần Thị Bình', phone: '0912345602', province: 'ha-noi', roles: ['CUSTOMER'] },
  { id: 9, email: 'chau.le@example.com', fullName: 'Lê Minh Châu', phone: '0912345603', province: 'ha-noi', roles: ['CUSTOMER'] },
  { id: 10, email: 'dung.pham@example.com', fullName: 'Phạm Quốc Dũng', phone: '0912345604', province: 'ha-noi', roles: ['CUSTOMER'] },
  { id: 11, email: 'ha.hoang@example.com', fullName: 'Hoàng Thu Hà', phone: '0912345605', province: 'ha-noi', roles: ['CUSTOMER'] },
  { id: 12, email: 'khang.vo@carmarket.vn', fullName: 'Võ Đức Khang', phone: '0912345606', province: 'ha-noi', roles: ['CUSTOMER', 'STAFF'], bio: 'Nhân viên kiểm duyệt nội dung.' },
  { id: 13, email: 'linh.dang@example.com', fullName: 'Đặng Mai Linh', phone: '0912345607', province: 'ha-noi', roles: ['CUSTOMER'] },
  { id: 14, email: 'tai.bui@example.com', fullName: 'Bùi Văn Tài', phone: '0912345608', province: 'ha-noi', roles: ['CUSTOMER'], locked: 'Gửi tin nhắn quảng cáo, làm phiền nhiều lần' },
];

// Màu ngoại thất mẫu và mã màu dùng cho ảnh minh họa
const colorHex = {
  'Trắng': '#eef0f3', 'Đen': '#22262c', 'Bạc': '#b9c0c8', 'Xám': '#6b7480', 'Đỏ': '#b8322a',
  'Xanh dương': '#24508f', 'Nâu': '#7b5a3c', 'Vàng cát': '#cfb27f', 'Xanh rêu': '#4d5d43', 'Cam': '#d9772b',
};

// Tin đăng mẫu (giữ đúng thứ tự 40 xe để khớp ảnh car-1..40). Mọi xe thuộc showroom (id 7) tại Hà Nội.
const cars = [
  { seller: 7, brand: 'toyota', model: 'Camry', version: '2.5Q', year: 2020, km: 60000, price: 915e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đen', interior: 'Kem', seats: 5, doors: 4, engine: 2.5, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Cầu Giấy', daysAgo: 3, views: 412, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cảm biến mưa'], note: 'Xe một chủ từ mới, bảo dưỡng định kỳ tại hãng Toyota, sổ bảo dưỡng đầy đủ. Nội thất da kem còn rất đẹp, không đâm đụng, không ngập nước.' },
  { seller: 7, brand: 'toyota', model: 'Vios', version: '1.5G CVT', year: 2021, km: 52000, price: 435e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'CVT', color: 'Trắng', interior: 'Đen', seats: 5, doors: 4, engine: 1.5, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Long Biên', daysAgo: 5, views: 268, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim'], note: 'Xe gia đình đi làm hằng ngày, tiết kiệm nhiên liệu. Lốp mới thay năm ngoái, máy số êm.' },
  { seller: 7, brand: 'honda', model: 'CR-V', version: 'L 1.5 Turbo', year: 2020, km: 55000, price: 805e6, body: 'CROSSOVER', fuel: 'GASOLINE', trans: 'CVT', color: 'Trắng', interior: 'Đen', seats: 7, doors: 5, engine: 1.5, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Ba Đình', daysAgo: 2, views: 356, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Hỗ trợ giữ làn'], note: 'Bản L cao cấp nhất, bảy chỗ rộng rãi. Xe chạy đường dài là chủ yếu, đã kiểm tra tại hãng không lỗi.' },
  { seller: 7, brand: 'hyundai', model: 'Tucson', version: '2.0 Xăng đặc biệt', year: 2022, km: 35000, price: 785e6, body: 'CROSSOVER', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Xám', interior: 'Đen', seats: 5, doors: 5, engine: 2.0, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Thanh Xuân', daysAgo: 6, views: 199, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Camera 360 độ'], note: 'Thế hệ mới, màn hình lớn, nhiều tính năng an toàn. Còn bảo hành hãng.' },
  { seller: 7, brand: 'mazda', model: 'CX-5', version: '2.0 Premium', year: 2021, km: 42000, price: 735e6, body: 'CROSSOVER', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đỏ', interior: 'Đen', seats: 5, doors: 5, engine: 2.0, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Nam Từ Liêm', daysAgo: 4, views: 301, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cảnh báo điểm mù', 'Hiển thị thông tin trên kính lái'], note: 'Màu đỏ pha lê đặc trưng, xe nữ chạy giữ gìn. Bảo dưỡng định kỳ tại hãng Mazda.' },
  { seller: 7, brand: 'mitsubishi', model: 'Xpander', version: '1.5 AT', year: 2022, km: 30000, price: 545e6, body: 'MPV', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Bạc', interior: 'Đen', seats: 7, doors: 5, engine: 1.5, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Hoài Đức', daysAgo: 8, views: 177, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim'], note: 'Xe bảy chỗ gia đình, gầm cao, chi phí nuôi thấp.' },
  { seller: 7, brand: 'ford', model: 'Ranger', version: 'Wildtrak 2.0 Bi-Turbo 4x4', year: 2019, km: 85000, price: 645e6, body: 'PICKUP', fuel: 'DIESEL', trans: 'AUTOMATIC', color: 'Cam', interior: 'Đen', seats: 5, doors: 4, engine: 2.0, origin: 'IMPORTED', owners: 2, province: 'ha-noi', district: 'Hà Đông', daysAgo: 10, views: 233, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Khởi động bằng nút bấm', 'Đèn pha LED'], note: 'Bán tải hai cầu, đã lắp nắp thùng thấp. Máy dầu khỏe, hộp số mười cấp.' },
  { seller: 7, brand: 'ford', model: 'Everest', version: 'Titanium 2.0 4x2', year: 2021, km: 50000, price: 1085e6, body: 'SUV', fuel: 'DIESEL', trans: 'AUTOMATIC', color: 'Đen', interior: 'Nâu', seats: 7, doors: 5, engine: 2.0, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Cầu Giấy', daysAgo: 12, views: 140, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Camera 360 độ', 'Cảnh báo điểm mù', 'Hỗ trợ giữ làn'], note: 'Gầm cao bảy chỗ, nội thất da nâu. Xe gia đình đi du lịch, không kinh doanh dịch vụ.' },
  { seller: 7, brand: 'vinfast', model: 'VF 8', version: 'Plus', year: 2023, km: 20000, price: 795e6, body: 'SUV', fuel: 'ELECTRIC', trans: 'AUTOMATIC', color: 'Xanh dương', interior: 'Đen', seats: 5, doors: 5, engine: 0, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Hà Đông', daysAgo: 1, views: 388, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Camera 360 độ', 'Cảnh báo điểm mù', 'Hỗ trợ giữ làn', 'Ga tự động thích ứng', 'Âm thanh cao cấp', 'Sạc không dây', 'Cảm biến mưa', 'Đèn pha tự động'], note: 'Xe điện, pin thuê bao, còn bảo hành dài. Nhiều tính năng hỗ trợ lái thông minh.' },
  { seller: 7, brand: 'vinfast', model: 'VF 5', version: 'Plus', year: 2024, km: 8000, price: 425e6, body: 'CROSSOVER', fuel: 'ELECTRIC', trans: 'AUTOMATIC', color: 'Vàng cát', interior: 'Đen', seats: 5, doors: 5, engine: 0, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Thanh Trì', daysAgo: 7, views: 215, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim'], note: 'Xe gần như mới, đi trong phố. Pin mua đứt.' },
  { seller: 7, brand: 'vinfast', model: 'Fadil', version: 'Cao cấp', year: 2021, km: 40000, price: 315e6, body: 'HATCHBACK', fuel: 'GASOLINE', trans: 'CVT', color: 'Đỏ', interior: 'Đen', seats: 5, doors: 5, engine: 1.4, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Hai Bà Trưng', daysAgo: 9, views: 150, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim'], note: 'Xe nhỏ gọn dễ đi phố, sáu túi khí.' },
  { seller: 7, brand: 'vinfast', model: 'Lux SA2.0', version: 'Nâng cao', year: 2020, km: 60000, price: 745e6, body: 'SUV', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đen', interior: 'Nâu', seats: 7, doors: 5, engine: 2.0, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Thanh Xuân', daysAgo: 14, views: 122, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau'], note: 'Động cơ khỏe, khung gầm chắc chắn. Đã bảo dưỡng lớn ở sáu mươi nghìn km.' },
  { seller: 7, brand: 'hyundai', model: 'Accent', version: '1.4 AT Đặc biệt', year: 2021, km: 45000, price: 395e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Trắng', interior: 'Đen', seats: 5, doors: 4, engine: 1.4, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Hoàng Mai', daysAgo: 11, views: 205, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim'], note: 'Xe gia đình, chưa chạy dịch vụ. Biển số Hà Nội.' },
  { seller: 7, brand: 'hyundai', model: 'Grand i10', version: '1.2 AT', year: 2020, km: 50000, price: 325e6, body: 'HATCHBACK', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Bạc', interior: 'Đen', seats: 5, doors: 5, engine: 1.2, origin: 'DOMESTIC', owners: 2, province: 'ha-noi', district: 'Đông Anh', daysAgo: 13, views: 98, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng'], note: 'Xe nhỏ tiết kiệm, phù hợp người mới lái.' },
  { seller: 7, brand: 'hyundai', model: 'Santa Fe', version: '2.2 Dầu cao cấp', year: 2021, km: 60000, price: 995e6, body: 'SUV', fuel: 'DIESEL', trans: 'AUTOMATIC', color: 'Trắng', interior: 'Đen', seats: 7, doors: 5, engine: 2.2, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Đống Đa', daysAgo: 15, views: 174, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Camera 360 độ', 'Cảnh báo điểm mù', 'Hỗ trợ giữ làn', 'Ga tự động thích ứng'], note: 'Bản máy dầu cao cấp nhất, tiết kiệm nhiên liệu. Xe đi đường trường nhiều.' },
  { seller: 7, brand: 'kia', model: 'Morning', version: '1.25 MT', year: 2019, km: 70000, price: 225e6, body: 'HATCHBACK', fuel: 'GASOLINE', trans: 'MANUAL', color: 'Trắng', interior: 'Đen', seats: 5, doors: 5, engine: 1.2, origin: 'DOMESTIC', owners: 2, province: 'ha-noi', district: 'Hoàng Mai', daysAgo: 16, views: 87, feats: ['Túi khí', 'Phanh chống bó cứng', 'Cảm biến lùi'], note: 'Xe nhỏ số sàn, chi phí thấp, phù hợp tập lái và đi phố.' },
  { seller: 7, brand: 'kia', model: 'Seltos', version: '1.4 Turbo Cao cấp', year: 2021, km: 40000, price: 555e6, body: 'CROSSOVER', fuel: 'GASOLINE', trans: 'DCT', color: 'Cam', interior: 'Đen', seats: 5, doors: 5, engine: 1.4, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Long Biên', daysAgo: 6, views: 190, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời'], note: 'Máy tăng áp mạnh, hộp số ly hợp kép bảy cấp. Đã dán phim cách nhiệt.' },
  { seller: 7, brand: 'kia', model: 'Carnival', version: '2.2D Signature', year: 2022, km: 35000, price: 1195e6, body: 'MPV', fuel: 'DIESEL', trans: 'AUTOMATIC', color: 'Xám', interior: 'Nâu', seats: 8, doors: 5, engine: 2.2, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Gia Lâm', daysAgo: 4, views: 260, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Camera 360 độ', 'Cảnh báo điểm mù', 'Hỗ trợ giữ làn', 'Ga tự động thích ứng', 'Âm thanh cao cấp', 'Sạc không dây', 'Cảm biến mưa', 'Đèn pha tự động'], note: 'Xe gia đình đông người, cửa trượt điện hai bên, ghế thương gia hàng thứ hai.' },
  { seller: 7, brand: 'mazda', model: 'Mazda3', version: '1.5 Luxury', year: 2020, km: 48000, price: 525e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Xanh dương', interior: 'Đen', seats: 5, doors: 4, engine: 1.5, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Đống Đa', daysAgo: 18, views: 164, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau'], note: 'Thiết kế đẹp, cách âm tốt. Xe chủ yếu đi trong phố.' },
  { seller: 7, brand: 'mitsubishi', model: 'Triton', version: '4x2 AT', year: 2020, km: 70000, price: 525e6, body: 'PICKUP', fuel: 'DIESEL', trans: 'AUTOMATIC', color: 'Bạc', interior: 'Đen', seats: 5, doors: 4, engine: 2.4, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Hoàn Kiếm', daysAgo: 20, views: 76, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng'], note: 'Bán tải một cầu số tự động, thùng rộng.' },
  { seller: 7, brand: 'mercedes-benz', model: 'C-Class', version: 'C 200 Avantgarde', year: 2021, km: 30000, price: 1250e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đen', interior: 'Đen', seats: 5, doors: 4, engine: 1.5, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Tây Hồ', daysAgo: 3, views: 320, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Camera 360 độ', 'Cảnh báo điểm mù', 'Hỗ trợ giữ làn', 'Ga tự động thích ứng', 'Âm thanh cao cấp', 'Sạc không dây', 'Cảm biến mưa', 'Đèn pha tự động'], note: 'Xe sang lướt, bảo dưỡng tại hãng Mercedes-Benz, còn bảo hành.' },
  { seller: 7, brand: 'bmw', model: '3 Series', version: '320i Sport Line', year: 2020, km: 40000, price: 1095e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Trắng', interior: 'Đỏ', seats: 5, doors: 4, engine: 2.0, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Tây Hồ', daysAgo: 2, views: 145, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Âm thanh cao cấp'], note: 'Sedan thể thao nhập khẩu, cảm giác lái chắc chắn, nội thất da đỏ nổi bật, bảo dưỡng định kỳ đầy đủ.' },
  { seller: 7, brand: 'nissan', model: 'Navara', version: 'EL 2.5 AT', year: 2021, km: 45000, price: 545e6, body: 'PICKUP', fuel: 'DIESEL', trans: 'AUTOMATIC', color: 'Nâu', interior: 'Đen', seats: 5, doors: 4, engine: 2.5, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Bắc Từ Liêm', daysAgo: 17, views: 66, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim'], note: 'Bán tải đi làm và chở hàng nhẹ, máy dầu bền.' },
  { seller: 7, brand: 'toyota', model: 'Fortuner', version: '2.4 AT 4x2', year: 2020, km: 80000, price: 895e6, body: 'SUV', fuel: 'DIESEL', trans: 'AUTOMATIC', color: 'Bạc', interior: 'Đen', seats: 7, doors: 5, engine: 2.4, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Nam Từ Liêm', daysAgo: 21, views: 210, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau'], note: 'Gầm cao bảy chỗ máy dầu, giữ giá tốt. Bảo dưỡng định kỳ đầy đủ.' },
  { seller: 7, brand: 'toyota', model: 'Corolla Cross', version: '1.8V', year: 2022, km: 30000, price: 745e6, body: 'CROSSOVER', fuel: 'GASOLINE', trans: 'CVT', color: 'Đỏ', interior: 'Đen', seats: 5, doors: 5, engine: 1.8, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Ba Đình', daysAgo: 9, views: 230, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cốp điện', 'Hỗ trợ giữ làn'], note: 'Xe nhập Thái Lan, gói an toàn chủ động đầy đủ.' },
  { seller: 7, brand: 'toyota', model: 'Innova', version: '2.0E MT', year: 2019, km: 95000, price: 455e6, body: 'MPV', fuel: 'GASOLINE', trans: 'MANUAL', color: 'Bạc', interior: 'Xám', seats: 8, doors: 5, engine: 2.0, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Thanh Xuân', daysAgo: 24, views: 111, feats: ['Túi khí', 'Phanh chống bó cứng', 'Cảm biến lùi', 'Điều hòa tự động'], note: 'Xe tám chỗ bền bỉ, gầm bệ chắc chắn.' },
  { seller: 7, brand: 'honda', model: 'Civic', version: 'RS 1.5 Turbo', year: 2022, km: 28000, price: 745e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'CVT', color: 'Xám', interior: 'Đen', seats: 5, doors: 4, engine: 1.5, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Nam Từ Liêm', daysAgo: 5, views: 186, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Hỗ trợ giữ làn', 'Ga tự động thích ứng'], note: 'Bản thể thao RS, gói an toàn Honda Sensing.' },
  // Các trạng thái khác để minh họa quy trình
  { seller: 7, brand: 'honda', model: 'City', version: 'RS 1.5', year: 2022, km: 25000, price: 498e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'CVT', color: 'Trắng', interior: 'Đen', seats: 5, doors: 4, engine: 1.5, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Ba Đình', daysAgo: 30, views: 420, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Khởi động bằng nút bấm'], note: 'Xe đã bán tại showroom TUAN ANH 88.', status: 'SOLD', soldDaysAgo: 8 },
  { seller: 7, brand: 'hyundai', model: 'Creta', version: '1.5 Cao cấp', year: 2023, km: 15000, price: 625e6, body: 'CROSSOVER', fuel: 'GASOLINE', trans: 'CVT', color: 'Trắng', interior: 'Đen', seats: 5, doors: 5, engine: 1.5, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Hoài Đức', daysAgo: 0, views: 0, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cửa sổ trời'], note: 'Xe mới nhập kho showroom, đang chờ duyệt.', status: 'PENDING' },
  { seller: 7, brand: 'kia', model: 'K3', version: '1.6 Premium', year: 2022, km: 28000, price: 585e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Xanh dương', interior: 'Đen', seats: 5, doors: 4, engine: 1.6, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Gia Lâm', daysAgo: 0, views: 0, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau'], note: 'Xe mới nhập kho showroom, đang chờ duyệt.', status: 'PENDING' },
  { seller: 7, brand: 'lexus', model: 'RX', version: 'RX 350', year: 2017, km: 90000, price: 2150e6, body: 'SUV', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đen', interior: 'Nâu', seats: 5, doors: 5, engine: 3.5, origin: 'IMPORTED', owners: 2, province: 'ha-noi', district: 'Cầu Giấy', daysAgo: 1, views: 0, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Camera 360 độ', 'Cảnh báo điểm mù', 'Hỗ trợ giữ làn', 'Ga tự động thích ứng', 'Âm thanh cao cấp', 'Sạc không dây', 'Cảm biến mưa', 'Đèn pha tự động'], note: 'Xe sang nhập Nhật, đang chờ duyệt.', status: 'PENDING' },
  { seller: 7, brand: 'toyota', model: 'Vios', version: '1.5E MT', year: 2017, km: 95000, price: 305e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'MANUAL', color: 'Bạc', interior: 'Xám', seats: 5, doors: 4, engine: 1.5, origin: 'DOMESTIC', owners: 2, province: 'ha-noi', district: 'Hai Bà Trưng', daysAgo: 6, views: 0, feats: ['Túi khí', 'Phanh chống bó cứng'], note: 'Xe số sàn đã qua hai chủ.', status: 'REJECTED', rejectReason: 'Ảnh chưa cho thấy rõ tình trạng thực tế của xe. Vui lòng bổ sung ảnh chụp thật nội thất, ngoại thất rồi gửi duyệt lại.' },
  { seller: 7, brand: 'peugeot', model: '3008', version: 'AL 1.6 Turbo', year: 2020, km: 45000, price: 685e6, body: 'CROSSOVER', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Xanh rêu', interior: 'Đen', seats: 5, doors: 5, engine: 1.6, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Hà Đông', daysAgo: 19, views: 133, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời'], note: 'Showroom đang tạm ẩn xe để bảo dưỡng nhẹ.', status: 'HIDDEN' },
  { seller: 7, brand: 'suzuki', model: 'XL7', version: '1.5 AT', year: 2021, km: 35000, price: 455e6, body: 'MPV', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Cam', interior: 'Đen', seats: 7, doors: 5, engine: 1.5, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Thanh Trì', daysAgo: 0, views: 0, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim'], note: 'Bản nháp chưa gửi duyệt.', status: 'DRAFT' },
  { seller: 7, brand: 'mercedes-benz', model: 'E-Class', version: 'E 300 AMG', year: 2023, km: 18000, price: 2490e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Trắng', interior: 'Nâu', seats: 5, doors: 4, engine: 2.0, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Cầu Giấy', daysAgo: 1, views: 425, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Âm thanh cao cấp'], note: 'Gói thể thao AMG, cửa sổ trời toàn cảnh, âm thanh Burmester, camera 360 độ.' },
  { seller: 7, brand: 'mercedes-benz', model: 'GLC', version: 'GLC 300 4MATIC', year: 2023, km: 15000, price: 2380e6, body: 'SUV', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đen', interior: 'Kem', seats: 5, doors: 5, engine: 2.0, origin: 'DOMESTIC', owners: 1, province: 'ha-noi', district: 'Hai Bà Trưng', daysAgo: 2, views: 390, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Âm thanh cao cấp'], note: 'GLC 300 4MATIC All-New, đèn Digital Light, màn hình dọc MBUX.' },
  { seller: 7, brand: 'mercedes-benz', model: 'S-Class', version: 'S 450 4MATIC Luxury', year: 2022, km: 22000, price: 4350e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đen', interior: 'Kem', seats: 5, doors: 4, engine: 3.0, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Ba Đình', daysAgo: 2, views: 518, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Âm thanh cao cấp'], note: 'Nội thất da Nappa màu kem, ghế thương gia massage, treo khí nén AIRMATIC.' },
  { seller: 7, brand: 'mercedes-benz', model: 'GLE', version: 'GLE 450 4MATIC', year: 2022, km: 26000, price: 3690e6, body: 'SUV', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Trắng', interior: 'Nâu', seats: 7, doors: 5, engine: 3.0, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Hoàng Mai', daysAgo: 3, views: 312, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Âm thanh cao cấp'], note: 'SUV 7 chỗ hạng sang, động cơ I6 3.0L EQ Boost, cửa hít, loa Burmester.' },
  { seller: 7, brand: 'mercedes-benz', model: 'G-Class', version: 'AMG G 63', year: 2022, km: 12000, price: 10950e6, body: 'SUV', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đen', interior: 'Đỏ', seats: 5, doors: 5, engine: 4.0, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Hoàn Kiếm', daysAgo: 1, views: 640, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Âm thanh cao cấp'], note: 'Động cơ V8 4.0L Biturbo, nội thất da đỏ thể thao, gói Night Package, mâm AMG 22 inch.' },
  { seller: 7, brand: 'mercedes-benz', model: 'Maybach S-Class', version: 'S 480 4MATIC', year: 2023, km: 9000, price: 7890e6, body: 'SEDAN', fuel: 'GASOLINE', trans: 'AUTOMATIC', color: 'Đen', interior: 'Kem', seats: 4, doors: 4, engine: 3.0, origin: 'IMPORTED', owners: 1, province: 'ha-noi', district: 'Đông Anh', daysAgo: 1, views: 585, feats: ['Túi khí', 'Phanh chống bó cứng', 'Camera lùi', 'Cảm biến lùi', 'Điều hòa tự động', 'Màn hình cảm ứng', 'Kết nối Apple CarPlay và Android Auto', 'Gương gập điện', 'Mâm hợp kim', 'Cân bằng điện tử', 'Ghế da', 'Ghế lái chỉnh điện', 'Khởi động bằng nút bấm', 'Chìa khóa thông minh', 'Đèn pha LED', 'Cửa gió hàng ghế sau', 'Cửa sổ trời', 'Cốp điện', 'Âm thanh cao cấp'], note: 'Khoang sau hạng nhất, bàn làm việc gấp gọn, tủ lạnh mini, chống ồn chủ động.' },
];

module.exports = {
  roles, permissions, rolePermissions, provinces, districts, brands, bodyTypes, fuelTypes, transmissions, features,
  admins, showroom, sampleUsers, cars, colorHex, ADMIN_DEFAULT_PASSWORD, SHOWROOM_DEFAULT_PASSWORD, SAMPLE_USER_PASSWORD,
};
