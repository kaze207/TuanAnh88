'use strict';
/**
 * Sinh các file SQL nạp dữ liệu từ scripts/seed-data.js:
 *   database/03_seed_master.sql  - vai trò, quyền, địa điểm (Hà Nội), danh mục xe
 *   database/04_seed_admins.sql  - 6 tài khoản Admin của nhóm và tài khoản showroom TUAN ANH 88
 *   database/05_seed_sample.sql  - dữ liệu mẫu để chạy thử (khách hàng, xe của showroom tại Hà Nội, lịch hẹn, giao dịch...)
 * và ảnh minh họa xe trong frontend/assets/img/cars/sample/
 * Chạy: npm run seed:generate
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const data = require('./seed-data');
const { drawCar } = require('./car-illustration');
const { buildCarSearchText } = require('../src/utils/text');

const ROOT = path.resolve(__dirname, '..', '..');
const DB_DIR = path.join(ROOT, 'database');
const IMG_DIR = path.join(ROOT, 'frontend', 'assets', 'img', 'cars', 'sample');

const q = (s) => (s === null || s === undefined ? 'NULL' : `N'${String(s).replace(/'/g, "''")}'`);
const v = (s) => (s === null || s === undefined ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`);
const num = (n) => (n === null || n === undefined ? 'NULL' : String(n));
const ago = (days, hours = 0) => `DATEADD(HOUR, -${Math.round(days * 24 + hours)}, SYSUTCDATETIME())`;
// Thời điểm theo giờ Việt Nam (UTC+7) của ngày cách hôm nay "days" ngày
const vnAt = (days, vnHour) => `DATEADD(HOUR, ${vnHour - 7}, CAST(CAST(DATEADD(DAY, ${days}, SYSUTCDATETIME()) AS DATE) AS DATETIME2(0)))`;

function header(title) {
  return `/* =====================================================================
   TUAN ANH 88 - ${title}
   File được sinh tự động bởi backend/scripts/generate-seed-sql.js
   ===================================================================== */
USE CarMarket;
GO
SET NOCOUNT ON;
GO
`;
}

function identityInsert(table, columns, rows) {
  if (!rows.length) return '';
  const lines = rows.map((r) => `    (${r.join(', ')})`).join(',\n');
  return `SET IDENTITY_INSERT dbo.${table} ON;
INSERT INTO dbo.${table} (${columns.join(', ')}) VALUES
${lines};
SET IDENTITY_INSERT dbo.${table} OFF;
GO
`;
}

function insert(table, columns, rows) {
  if (!rows.length) return '';
  const lines = rows.map((r) => `    (${r.join(', ')})`).join(',\n');
  return `INSERT INTO dbo.${table} (${columns.join(', ')}) VALUES
${lines};
GO
`;
}

/* ------------------------------------------------------------------ */
function buildMaster() {
  let sql = header('Bước 3: Dữ liệu danh mục (vai trò, quyền, địa điểm Hà Nội, danh mục xe)');
  sql += identityInsert('Roles', ['RoleId', 'Code', 'Name', 'Description'],
    data.roles.map((r) => [r.id, v(r.code), q(r.name), q(r.description)]));
  sql += identityInsert('Permissions', ['PermissionId', 'Code', 'Name', 'GroupName'],
    data.permissions.map((p) => [p.id, v(p.code), q(p.name), q(p.group)]));
  const rp = [];
  for (const role of data.roles) {
    for (const code of data.rolePermissions[role.code]) {
      const perm = data.permissions.find((p) => p.code === code);
      if (!perm) throw new Error(`Thiếu quyền ${code}`);
      rp.push([role.id, perm.id]);
    }
  }
  sql += insert('RolePermissions', ['RoleId', 'PermissionId'], rp);

  sql += identityInsert('Provinces', ['ProvinceId', 'Name', 'Slug', 'UnitType', 'Region', 'Latitude', 'Longitude', 'SortOrder'],
    data.provinces.map((p) => [p.id, q(p.name), v(p.slug), v(p.unitType), v(p.region), p.lat, p.lng, p.sort]));

  const districtRows = [];
  const wardRows = [];
  let dId = 0;
  let wId = 0;
  for (const [slug, dmap] of Object.entries(data.districts)) {
    const prov = data.provinces.find((p) => p.slug === slug);
    for (const [dName, info] of Object.entries(dmap)) {
      dId += 1;
      districtRows.push([dId, prov.id, q(dName), info.lat, info.lng]);
      for (const wName of info.wards) {
        wId += 1;
        wardRows.push([wId, dId, q(wName)]);
      }
    }
  }
  sql += identityInsert('Districts', ['DistrictId', 'ProvinceId', 'Name', 'Latitude', 'Longitude'], districtRows);
  sql += identityInsert('Wards', ['WardId', 'DistrictId', 'Name'], wardRows);

  sql += identityInsert('Brands', ['BrandId', 'Name', 'Slug', 'Country', 'SortOrder'],
    data.brands.map((b, i) => [i + 1, q(b[0]), v(b[1]), q(b[2]), i + 1]));
  const modelRows = [];
  let mId = 0;
  data.brands.forEach((b, i) => b[3].forEach((m) => { mId += 1; modelRows.push([mId, i + 1, q(m)]); }));
  sql += identityInsert('Models', ['ModelId', 'BrandId', 'Name'], modelRows);
  sql += identityInsert('BodyTypes', ['BodyTypeId', 'Code', 'Name', 'SortOrder'], data.bodyTypes.map((b, i) => [i + 1, v(b[0]), q(b[1]), i + 1]));
  sql += identityInsert('FuelTypes', ['FuelTypeId', 'Code', 'Name', 'SortOrder'], data.fuelTypes.map((b, i) => [i + 1, v(b[0]), q(b[1]), i + 1]));
  sql += identityInsert('Transmissions', ['TransmissionId', 'Code', 'Name', 'SortOrder'], data.transmissions.map((b, i) => [i + 1, v(b[0]), q(b[1]), i + 1]));
  sql += identityInsert('Features', ['FeatureId', 'Name', 'GroupName', 'SortOrder'], data.features.map((f, i) => [i + 1, q(f[0]), q(f[1]), i + 1]));
  sql += `PRINT N'Đã nạp dữ liệu danh mục';\nGO\n`;
  return { sql, districtRows, wardRows };
}

/* ------------------------------------------------------------------ */
function buildAdmins() {
  let sql = header('Bước 4: 6 tài khoản Admin và tài khoản showroom TUAN ANH 88');
  sql += `-- Mật khẩu mặc định của 6 tài khoản Admin: ${data.ADMIN_DEFAULT_PASSWORD}
-- Tài khoản showroom TUAN ANH 88 (duy nhất được bán xe): ${data.showroom.email} / ${data.SHOWROOM_DEFAULT_PASSWORD}
-- Mật khẩu được băm bằng bcrypt (không lưu mật khẩu gốc). Hãy đổi mật khẩu và số hotline sau lần đăng nhập đầu tiên.
-- Muốn đổi tên/email theo thành viên thật: sửa backend/scripts/seed-data.js rồi chạy "npm run seed:generate".
`;
  const rows = data.admins.map((a) => {
    const hash = bcrypt.hashSync(data.ADMIN_DEFAULT_PASSWORD, 10);
    return [a.id, v(a.email), v(hash), q(a.fullName), v(a.phone), 'NULL', 1, ago(60)];
  });
  const sr = data.showroom;
  rows.push([sr.id, v(sr.email), v(bcrypt.hashSync(data.SHOWROOM_DEFAULT_PASSWORD, 10)), q(sr.fullName), v(sr.phone), q(sr.bio), 1, ago(60)]);
  sql += identityInsert('Users', ['UserId', 'Email', 'PasswordHash', 'FullName', 'Phone', 'Bio', 'ProvinceId', 'CreatedAt'], rows);
  const roleRows = [...data.admins.map((a) => [a.id, 1]), [sr.id, 3]];
  sql += insert('UserRoles', ['UserId', 'RoleId'], roleRows);
  sql += `-- Kiểm tra
SELECT u.UserId, u.Email, u.FullName, r.Code AS RoleCode
FROM dbo.Users u
JOIN dbo.UserRoles ur ON ur.UserId = u.UserId
JOIN dbo.Roles r ON r.RoleId = ur.RoleId
WHERE r.Code IN ('ADMIN', 'SELLER')
ORDER BY u.UserId;
GO
PRINT N'Đã tạo 6 tài khoản Admin và tài khoản showroom TUAN ANH 88';
GO
`;
  return sql;
}

/* ------------------------------------------------------------------ */
function buildSample(master) {
  let sql = header('Bước 5: Dữ liệu mẫu để chạy thử (có thể bỏ qua khi triển khai thật)');
  const provinceBySlug = Object.fromEntries(data.provinces.map((p) => [p.slug, p]));
  const roleByCode = Object.fromEntries(data.roles.map((r) => [r.code, r]));
  const srId = data.showroom.id;

  // Người dùng mẫu (id 8..14, không gồm showroom id 7 đã tạo ở bước 4)
  const userRows = data.sampleUsers.map((u) => [
    u.id, v(u.email), v(bcrypt.hashSync(data.SAMPLE_USER_PASSWORD, 10)), q(u.fullName), v(u.phone), q(u.bio || null),
    provinceBySlug[u.province].id, v(u.locked ? 'LOCKED' : 'ACTIVE'), q(u.locked || null), ago(40 - u.id),
  ]);
  sql += `-- Mật khẩu của mọi tài khoản mẫu: ${data.SAMPLE_USER_PASSWORD}\n`;
  sql += identityInsert('Users', ['UserId', 'Email', 'PasswordHash', 'FullName', 'Phone', 'Bio', 'ProvinceId', 'Status', 'LockReason', 'CreatedAt'], userRows);
  const urRows = [];
  data.sampleUsers.forEach((u) => u.roles.forEach((code) => urRows.push([u.id, roleByCode[code].id, 1])));
  sql += insert('UserRoles', ['UserId', 'RoleId', 'AssignedBy'], urRows);

  // Tra cứu id
  const brandIdx = Object.fromEntries(data.brands.map((b, i) => [b[1], i + 1]));
  const modelIds = {};
  let mId = 0;
  data.brands.forEach((b) => b[3].forEach((m) => { mId += 1; modelIds[`${b[1]}|${m}`] = mId; }));
  const bodyId = Object.fromEntries(data.bodyTypes.map((b, i) => [b[0], i + 1]));
  const fuelId = Object.fromEntries(data.fuelTypes.map((b, i) => [b[0], i + 1]));
  const transId = Object.fromEntries(data.transmissions.map((b, i) => [b[0], i + 1]));
  const featureId = Object.fromEntries(data.features.map((f, i) => [f[0], i + 1]));
  const districtId = (provSlug, name) => {
    if (!name) return null;
    const prov = provinceBySlug[provSlug];
    const row = master.districtRows.find((r) => r[1] === prov.id && r[2] === q(name));
    if (!row) throw new Error(`Không tìm thấy khu vực ${name} của ${provSlug}`);
    return row[0];
  };

  fs.mkdirSync(IMG_DIR, { recursive: true });
  for (const f of fs.readdirSync(IMG_DIR)) { if (f.endsWith('.svg')) fs.unlinkSync(path.join(IMG_DIR, f)); }

  const carRows = [];
  const imageRows = [];
  const featureRows = [];
  const modRows = [];
  let imageId = 0;
  data.cars.forEach((c, idx) => {
    const id = idx + 1;
    c.id = id;
    const brand = data.brands[brandIdx[c.brand] - 1];
    const modelId = modelIds[`${c.brand}|${c.model}`];
    if (!modelId) throw new Error(`Không tìm thấy dòng xe ${c.brand} ${c.model}`);
    const prov = provinceBySlug[c.province];
    const status = c.status || 'APPROVED';
    c.status = status;
    const title = `${brand[0]} ${c.model} ${c.version} ${c.year}`;
    c.title = title;
    const searchText = buildCarSearchText({
      title, brandName: brand[0], modelName: c.model, version: c.version, year: c.year, color: c.color,
      districtName: c.district, provinceName: prov.name,
    });
    const desc = `${c.note}\n\nThông tin thêm: xe ${c.color.toLowerCase()}, nội thất ${c.interior.toLowerCase()}, ${c.seats} chỗ ngồi, đã đi ${c.km.toLocaleString('vi-VN')} km. Xe thuộc sở hữu showroom TUAN ANH 88, bán trực tiếp không qua trung gian. Xem xe và làm thủ tục tại Hà Nội.`;
    const created = ago(c.daysAgo, idx % 5);
    const approvedAt = ['APPROVED', 'SOLD', 'HIDDEN'].includes(status) ? ago(Math.max(c.daysAgo - 0.2, 0)) : 'NULL';
    const submittedAt = status === 'DRAFT' ? 'NULL' : created;
    carRows.push([
      id, srId, modelId, bodyId[c.body], fuelId[c.fuel], transId[c.trans], q(title), q(c.version), c.year, c.km,
      c.price.toFixed(2), 1, q(c.color), q(c.interior), c.seats, c.doors, Number(c.engine).toFixed(1), v(c.origin), c.owners,
      q(desc), prov.id, num(districtId(c.province, c.district)), q(searchText), v(status), q(c.rejectReason || null),
      c.views, submittedAt, approvedAt, status === 'SOLD' ? ago(c.soldDaysAgo) : 'NULL', created, created,
    ]);
    for (let k = 0; k < 3; k += 1) {
      imageId += 1;
      const jpgFile = `car-${id}-${k + 1}.jpg`;
      const svgFile = `car-${id}-${k + 1}.svg`;
      let file = jpgFile;
      if (!fs.existsSync(path.join(IMG_DIR, jpgFile))) {
        file = svgFile;
        fs.writeFileSync(path.join(IMG_DIR, svgFile), drawCar({
          id: `${id}${k}`, bodyCode: c.body, color: data.colorHex[c.color] || '#888888', background: k, label: `${brand[0]} ${c.model} ${c.year}`,
        }));
      }
      imageRows.push([imageId, id, q(`/assets/img/cars/sample/${file}`), k === 0 ? 1 : 0, k, created]);
    }
    [...new Set(c.feats)].forEach((fname) => {
      if (!featureId[fname]) throw new Error(`Không có tiện nghi ${fname}`);
      featureRows.push([id, featureId[fname]]);
    });
    const moderator = id % 2 === 0 ? 12 : 1;
    if (['APPROVED', 'SOLD', 'HIDDEN'].includes(status)) {
      modRows.push([id, moderator, v('APPROVE'), v('PENDING'), v('APPROVED'), 'NULL', approvedAt]);
    }
    if (status === 'REJECTED') {
      modRows.push([id, 1, v('REJECT'), v('PENDING'), v('REJECTED'), q(c.rejectReason), ago(c.daysAgo - 1)]);
    }
  });

  sql += identityInsert('Cars', ['CarId', 'SellerId', 'ModelId', 'BodyTypeId', 'FuelTypeId', 'TransmissionId', 'Title', 'Version',
    'ManufactureYear', 'Mileage', 'Price', 'IsNegotiable', 'ExteriorColor', 'InteriorColor', 'Seats', 'Doors', 'EngineCapacity',
    'Origin', 'OwnerCount', 'Description', 'ProvinceId', 'DistrictId', 'SearchText', 'Status', 'RejectReason', 'ViewCount',
    'SubmittedAt', 'ApprovedAt', 'SoldAt', 'CreatedAt', 'UpdatedAt'], carRows);
  sql += identityInsert('CarImages', ['ImageId', 'CarId', 'ImageUrl', 'IsPrimary', 'SortOrder', 'CreatedAt'], imageRows);
  sql += insert('CarFeatures', ['CarId', 'FeatureId'], featureRows);
  sql += insert('ModerationLogs', ['CarId', 'ModeratorId', 'Action', 'FromStatus', 'ToStatus', 'Reason', 'CreatedAt'], modRows);

  const carByKey = (brand, model, status) => data.cars.find((c) => c.brand === brand && c.model === model && (!status || c.status === status));
  const camry = carByKey('toyota', 'Camry');
  const crv = carByKey('honda', 'CR-V');
  const cx5 = carByKey('mazda', 'CX-5');
  const seltos = carByKey('kia', 'Seltos');
  const city = carByKey('honda', 'City', 'SOLD');
  const mazda3 = carByKey('mazda', 'Mazda3');
  const vf8 = carByKey('vinfast', 'VF 8');
  const tucson = carByKey('hyundai', 'Tucson');
  const ranger = carByKey('ford', 'Ranger');

  // Yêu thích
  sql += insert('Favorites', ['UserId', 'CarId', 'CreatedAt'], [
    [10, camry.id, ago(2)], [10, cx5.id, ago(3)], [10, vf8.id, ago(1)], [11, crv.id, ago(1)], [11, tucson.id, ago(4)], [2, camry.id, ago(1)],
  ]);

  // Lịch hẹn xem xe
  sql += identityInsert('Appointments', ['AppointmentId', 'CarId', 'BuyerId', 'ScheduledAt', 'DurationMinutes', 'Note', 'Status', 'CancelReason', 'CancelledBy', 'ConfirmedAt', 'CompletedAt', 'CancelledAt', 'CreatedAt', 'UpdatedAt'], [
    [1, camry.id, 10, vnAt(2, 9), 60, q('Em muốn xem xe và lái thử quanh khu vực.'), v('CONFIRMED'), 'NULL', 'NULL', ago(1), 'NULL', 'NULL', ago(2), ago(1)],
    [2, crv.id, 11, vnAt(3, 15), 60, q('Cho em xem xe vào chiều thứ bảy được không ạ?'), v('PENDING'), 'NULL', 'NULL', 'NULL', 'NULL', 'NULL', ago(1), ago(1)],
    [3, city.id, 10, vnAt(-10, 10), 60, q('Xem xe và kiểm tra giấy tờ.'), v('COMPLETED'), 'NULL', 'NULL', ago(11), ago(10), 'NULL', ago(12), ago(10)],
    [4, cx5.id, 11, vnAt(-2, 16), 60, q('Hẹn xem xe sau giờ làm.'), v('CANCELLED'), q('Showroom bận đột xuất, xin hẹn lại ngày khác.'), srId, 'NULL', 'NULL', ago(3), ago(4), ago(3)],
    [5, seltos.id, 10, vnAt(-1, 9), 60, q('Xem xe buổi sáng.'), v('CONFIRMED'), 'NULL', 'NULL', ago(3), 'NULL', 'NULL', ago(4), ago(3)],
    [6, mazda3.id, 11, vnAt(-5, 14), 60, q('Xem xe Mazda3.'), v('COMPLETED'), 'NULL', 'NULL', ago(6), ago(5), 'NULL', ago(7), ago(5)],
  ]);

  // Giao dịch: City đã hoàn thành, Mazda3 đang chờ người mua xác nhận
  sql += identityInsert('Transactions', ['TransactionId', 'CarId', 'BuyerId', 'AppointmentId', 'AgreedPrice', 'Status', 'Note', 'CreatedAt', 'CompletedAt', 'CancelledAt'], [
    [1, city.id, 10, 3, (480e6).toFixed(2), v('COMPLETED'), q('Thanh toán chuyển khoản, đã sang tên.'), ago(9), ago(8), 'NULL'],
    [2, mazda3.id, 11, 6, (515e6).toFixed(2), v('PENDING'), q('Chờ người mua xác nhận đã nhận xe.'), ago(1), 'NULL', 'NULL'],
  ]);
  sql += insert('TransactionStatusHistory', ['TransactionId', 'FromStatus', 'ToStatus', 'ChangedBy', 'Note', 'ChangedAt'], [
    [1, 'NULL', v('PENDING'), srId, q('Showroom tạo giao dịch'), ago(9)],
    [1, v('PENDING'), v('COMPLETED'), 10, q('Người mua xác nhận đã nhận xe'), ago(8)],
    [2, 'NULL', v('PENDING'), srId, q('Showroom tạo giao dịch'), ago(1)],
  ]);
  sql += insert('Reviews', ['TransactionId', 'Rating', 'Comment', 'CreatedAt', 'UpdatedAt'], [
    [1, 5, q('Xe đúng như mô tả, showroom TUAN ANH 88 hỗ trợ nhiệt tình, sang tên nhanh. Rất hài lòng!'), ago(7), ago(7)],
  ]);

  // Hội thoại và tin nhắn (đều với showroom id 7)
  sql += identityInsert('Conversations', ['ConversationId', 'CarId', 'BuyerId', 'SellerId', 'CreatedAt'], [
    [1, camry.id, 10, srId, ago(3)],
    [2, crv.id, 11, srId, ago(2)],
  ]);
  sql += insert('Messages', ['ConversationId', 'SenderId', 'Content', 'IsRead', 'CreatedAt'], [
    [1, 10, q('Chào showroom, xe Camry còn không ạ?'), 1, ago(3)],
    [1, srId, q('Chào bạn, xe vẫn còn tại showroom Hà Nội nhé. Bạn muốn xem xe hôm nào?'), 1, ago(2.9)],
    [1, 10, q('Em đặt lịch sáng ngày kia được không ạ?'), 1, ago(2.8)],
    [1, srId, q('Được bạn, showroom đã xác nhận lịch hẹn rồi.'), 0, ago(1)],
    [2, 11, q('Cho em hỏi xe CR-V có thương lượng thêm được không ạ?'), 1, ago(2)],
    [2, srId, q('Bạn ghé xem xe trực tiếp tại Hà Nội rồi showroom trao đổi giá tốt nhất nhé.'), 1, ago(1.9)],
    [2, 11, q('Dạ vâng, em đã gửi lịch hẹn chiều thứ bảy.'), 0, ago(1)],
  ]);

  // Báo cáo vi phạm
  sql += insert('Reports', ['ReporterId', 'TargetType', 'CarId', 'ReportedUserId', 'Reason', 'Description', 'Status', 'HandledBy', 'ResolutionNote', 'CreatedAt', 'UpdatedAt', 'ResolvedAt'], [
    [11, v('CAR'), ranger.id, 'NULL', v('WRONG_INFO'), q('Số km trong tin có vẻ không khớp với ảnh đồng hồ.'), v('PENDING'), 'NULL', 'NULL', ago(1), ago(1), 'NULL'],
    [10, v('USER'), 'NULL', 14, v('SPAM'), q('Tài khoản liên tục gửi tin nhắn quảng cáo.'), v('RESOLVED'), 1, q('Đã khóa tài khoản vi phạm.'), ago(6), ago(5), ago(5)],
  ]);

  // Thông báo
  sql += insert('Notifications', ['UserId', 'Type', 'Title', 'Content', 'LinkUrl', 'IsRead', 'CreatedAt'], [
    [10, v('APPOINTMENT_CONFIRMED'), q('Lịch hẹn đã được xác nhận'), q(`Showroom TUAN ANH 88 đã xác nhận lịch xem xe ${camry.title}.`), q('/account/appointments.html'), 0, ago(1)],
    [10, v('MESSAGE_NEW'), q('Tin nhắn mới'), q('Showroom TUAN ANH 88 vừa nhắn tin cho bạn.'), q('/account/messages.html?c=1'), 0, ago(1)],
    [11, v('TRANSACTION_CREATED'), q('Xác nhận giao dịch mua xe'), q(`Showroom đã tạo giao dịch cho xe ${mazda3.title}. Vui lòng xác nhận.`), q('/account/transactions.html'), 0, ago(1)],
    [srId, v('APPOINTMENT_NEW'), q('Có lịch hẹn xem xe mới'), q(`Hoàng Thu Hà muốn xem xe ${crv.title}.`), q('/seller/appointments.html'), 0, ago(1)],
    [srId, v('CAR_REJECTED'), q('Tin đăng bị từ chối'), q('Tin Toyota Vios 1.5E MT 2017 cần bổ sung ảnh thật.'), q('/seller/cars.html'), 1, ago(5)],
  ]);

  // Nhật ký quản trị
  sql += insert('AuditLogs', ['UserId', 'Action', 'EntityType', 'EntityId', 'Details', 'IpAddress', 'CreatedAt'], [
    [1, v('USER_LOCK'), v('User'), v('14'), q('{"reason":"Gửi tin nhắn quảng cáo, làm phiền nhiều lần"}'), v('127.0.0.1'), ago(5)],
    [1, v('REPORT_PROCESS'), v('Report'), v('2'), q('{"status":"RESOLVED"}'), v('127.0.0.1'), ago(5)],
    [1, v('ROLE_ASSIGN'), v('User'), v('12'), q('{"roles":["CUSTOMER","STAFF"]}'), v('127.0.0.1'), ago(30)],
  ]);

  sql += `PRINT N'Đã nạp dữ liệu mẫu';\nGO\n`;
  return sql;
}

const master = buildMaster();
fs.writeFileSync(path.join(DB_DIR, '03_seed_master.sql'), master.sql);
fs.writeFileSync(path.join(DB_DIR, '04_seed_admins.sql'), buildAdmins());
fs.writeFileSync(path.join(DB_DIR, '05_seed_sample.sql'), buildSample(master));
console.log('Đã sinh database/03_seed_master.sql, 04_seed_admins.sql, 05_seed_sample.sql và ảnh minh họa.');
