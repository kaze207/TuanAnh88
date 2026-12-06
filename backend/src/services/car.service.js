'use strict';
const db = require('../config/database');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const { normalizeSearch, escapeLike, buildCarSearchText, slugify } = require('../utils/text');
const carStatus = require('../utils/carStatus');
const { CAR_STATUS: S, PERMISSIONS: P, SERVICE_AREA } = require('../config/constants');
const notificationService = require('./notification.service');
const audit = require('./audit.service');
const showroom = require('./showroom.service');
const { deleteUploadedFile } = require('../middleware/upload');

const CARD_SELECT = `
  c.CarId AS id, c.Title AS title, c.Version AS version, c.ManufactureYear AS year, c.Mileage AS mileage,
  c.Price AS price, c.IsNegotiable AS isNegotiable, c.Status AS status, c.ViewCount AS viewCount,
  c.Origin AS origin, c.Seats AS seats, c.CreatedAt AS createdAt, c.ApprovedAt AS approvedAt, c.SoldAt AS soldAt,
  b.BrandId AS brandId, b.Name AS brandName, m.ModelId AS modelId, m.Name AS modelName,
  bt.Code AS bodyTypeCode, bt.Name AS bodyTypeName, ft.Code AS fuelTypeCode, ft.Name AS fuelTypeName,
  tr.Code AS transmissionCode, tr.Name AS transmissionName,
  p.ProvinceId AS provinceId, p.Name AS provinceName, cd.DistrictId AS districtId, cd.Name AS districtName,
  u.UserId AS sellerId, u.FullName AS sellerName,
  (SELECT TOP (1) ci.ImageUrl FROM dbo.CarImages ci WHERE ci.CarId = c.CarId
    ORDER BY ci.IsPrimary DESC, ci.SortOrder, ci.ImageId) AS thumbnailUrl`;

const CARD_FROM = `
  FROM dbo.Cars c
  JOIN dbo.Models m ON m.ModelId = c.ModelId
  JOIN dbo.Brands b ON b.BrandId = m.BrandId
  JOIN dbo.BodyTypes bt ON bt.BodyTypeId = c.BodyTypeId
  JOIN dbo.FuelTypes ft ON ft.FuelTypeId = c.FuelTypeId
  JOIN dbo.Transmissions tr ON tr.TransmissionId = c.TransmissionId
  JOIN dbo.Provinces p ON p.ProvinceId = c.ProvinceId
  LEFT JOIN dbo.Districts cd ON cd.DistrictId = c.DistrictId
  JOIN dbo.Users u ON u.UserId = c.SellerId`;

const SORTS = Object.freeze({
  newest: 'COALESCE(c.ApprovedAt, c.CreatedAt) DESC, c.CarId DESC',
  price_asc: 'c.Price ASC, c.CarId DESC',
  price_desc: 'c.Price DESC, c.CarId DESC',
  year_desc: 'c.ManufactureYear DESC, c.Price ASC, c.CarId DESC',
  mileage_asc: 'c.Mileage ASC, c.CarId DESC',
  popular: 'c.ViewCount DESC, c.CarId DESC',
});

const emptyToNull = (v) => (v === '' || v === undefined ? null : v);

function mapCard(row) {
  const { totalCount, ...rest } = row;
  return { ...rest, price: Number(row.price), slug: slugify(row.title), isFavorite: row.isFavorite === undefined ? undefined : Boolean(row.isFavorite) };
}

/** Xây điều kiện WHERE cho tìm kiếm công khai; mọi giá trị đều đi qua tham số.
 *  Luôn kèm phạm vi: chỉ xe của showroom TUAN ANH 88 và chỉ ở Hà Nội. */
function buildSearchWhere(filters, params) {
  const where = ["c.Status = 'APPROVED'", "u.Status = 'ACTIVE'", `(${showroom.publicCarScope('c')})`];
  const keyword = normalizeSearch(filters.q || '');
  if (keyword) {
    keyword.split(' ').filter(Boolean).slice(0, 6).forEach((word, i) => {
      params[`kw${i}`] = `%${escapeLike(word)}%`;
      where.push(`c.SearchText LIKE @kw${i}`);
    });
  }
  const eq = { brandId: 'b.BrandId', modelId: 'c.ModelId', bodyTypeId: 'c.BodyTypeId', fuelTypeId: 'c.FuelTypeId', transmissionId: 'c.TransmissionId', provinceId: 'c.ProvinceId', districtId: 'c.DistrictId', origin: 'c.Origin', sellerId: 'c.SellerId' };
  for (const [key, column] of Object.entries(eq)) {
    if (filters[key] !== undefined && filters[key] !== null && filters[key] !== '') {
      params[key] = filters[key];
      where.push(`${column} = @${key}`);
    }
  }
  const range = [
    ['priceMin', 'c.Price >= @priceMin'], ['priceMax', 'c.Price <= @priceMax'],
    ['yearMin', 'c.ManufactureYear >= @yearMin'], ['yearMax', 'c.ManufactureYear <= @yearMax'],
    ['mileageMax', 'c.Mileage <= @mileageMax'],
  ];
  for (const [key, clause] of range) {
    if (filters[key] !== undefined && filters[key] !== null) {
      params[key] = filters[key];
      where.push(clause);
    }
  }
  if (filters.excludeId) {
    params.excludeId = filters.excludeId;
    where.push('c.CarId <> @excludeId');
  }
  return where;
}

async function search(filters, viewer) {
  const params = { offset: (filters.page - 1) * filters.pageSize, pageSize: filters.pageSize, viewerId: viewer ? viewer.id : 0 };
  const where = buildSearchWhere(filters, params);
  const orderBy = SORTS[filters.sort] || SORTS.newest;
  const result = await db.query(
    `SELECT ${CARD_SELECT},
       CASE WHEN EXISTS (SELECT 1 FROM dbo.Favorites f WHERE f.CarId = c.CarId AND f.UserId = @viewerId) THEN 1 ELSE 0 END AS isFavorite,
       COUNT(*) OVER() AS totalCount
     ${CARD_FROM}
     WHERE ${where.join(' AND ')}
     ORDER BY ${orderBy}
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    params
  );
  const rows = result.recordset;
  return pageResult(rows.map(mapCard), rows.length ? rows[0].totalCount : 0, filters);
}

/** Lấy thông tin chủ tin và trạng thái để kiểm tra quyền */
async function getOwnership(carId, runner = db) {
  const result = await runner.query(
    `SELECT c.CarId AS id, c.SellerId AS sellerId, c.Status AS status, c.HiddenByModerator AS hiddenByModerator,
            c.Title AS title, c.Price AS price
     FROM dbo.Cars c WHERE c.CarId = @carId`,
    { carId }
  );
  const car = result.recordset[0];
  if (!car) throw ApiError.notFound('Không tìm thấy tin đăng');
  return car;
}

async function getBasics(carId) {
  const result = await db.query('SELECT CarId AS id, BodyTypeId AS bodyTypeId, Price AS price FROM dbo.Cars WHERE CarId = @carId', { carId });
  const car = result.recordset[0];
  if (!car) throw ApiError.notFound('Không tìm thấy tin đăng');
  return { ...car, price: Number(car.price) };
}

function assertCanManage(car, user) {
  const isOwner = car.sellerId === user.id && user.permissions.has(P.CAR_MANAGE_OWN);
  const isManager = user.permissions.has(P.CAR_MANAGE_ALL);
  if (!isOwner && !isManager) throw ApiError.forbidden('Bạn chỉ được thao tác trên tin đăng của mình');
  return { isOwner: car.sellerId === user.id, isManager };
}

function assertOwner(car, user) {
  if (car.sellerId !== user.id) throw ApiError.forbidden('Chỉ chủ tin mới được thực hiện thao tác này');
}

async function getDetail(carId, viewer, { countView = true } = {}) {
  const viewerId = viewer ? viewer.id : 0;
  const result = await db.query(
    `SELECT ${CARD_SELECT},
       c.ExteriorColor AS exteriorColor, c.InteriorColor AS interiorColor, c.Doors AS doors,
       c.EngineCapacity AS engineCapacity, c.OwnerCount AS ownerCount, c.Description AS description,
       c.WardId AS wardId, w.Name AS wardName, c.AddressLine AS addressLine,
       c.BodyTypeId AS bodyTypeId, c.FuelTypeId AS fuelTypeId, c.TransmissionId AS transmissionId,
       c.RejectReason AS rejectReason, c.HiddenByModerator AS hiddenByModerator, c.UpdatedAt AS updatedAt,
       u.AvatarUrl AS sellerAvatarUrl, u.Phone AS sellerPhone, u.Status AS sellerStatus, u.CreatedAt AS sellerSince,
       COALESCE(cd.Latitude, p.Latitude) AS lat, COALESCE(cd.Longitude, p.Longitude) AS lng,
       CASE WHEN ${showroom.publicCarScope('c')} THEN 1 ELSE 0 END AS inScope,
       (SELECT COUNT(*) FROM dbo.Favorites f WHERE f.CarId = c.CarId) AS favoriteCount,
       CASE WHEN EXISTS (SELECT 1 FROM dbo.Favorites f WHERE f.CarId = c.CarId AND f.UserId = @viewerId) THEN 1 ELSE 0 END AS isFavorite
     ${CARD_FROM}
     LEFT JOIN dbo.Wards w ON w.WardId = c.WardId
     WHERE c.CarId = @carId;

     SELECT ImageId AS id, ImageUrl AS url, IsPrimary AS isPrimary, SortOrder AS sortOrder
     FROM dbo.CarImages WHERE CarId = @carId ORDER BY IsPrimary DESC, SortOrder, ImageId;

     SELECT f.FeatureId AS id, f.Name AS name, f.GroupName AS groupName
     FROM dbo.CarFeatures cf JOIN dbo.Features f ON f.FeatureId = cf.FeatureId
     WHERE cf.CarId = @carId ORDER BY f.GroupName, f.SortOrder, f.Name;

     SELECT CAST(AVG(CAST(r.Rating AS DECIMAL(5,2))) AS DECIMAL(3,2)) AS avgRating, COUNT(r.ReviewId) AS reviewCount
     FROM dbo.Reviews r
     JOIN dbo.Transactions t ON t.TransactionId = r.TransactionId
     JOIN dbo.Cars sc ON sc.CarId = t.CarId
     WHERE r.IsHidden = 0 AND sc.SellerId = (SELECT SellerId FROM dbo.Cars WHERE CarId = @carId);

     SELECT TOP (1) a.AppointmentId AS id, a.ScheduledAt AS scheduledAt, a.Status AS status
     FROM dbo.Appointments a
     WHERE a.CarId = @carId AND a.BuyerId = @viewerId AND a.Status IN ('PENDING', 'CONFIRMED')
     ORDER BY a.ScheduledAt;

     SELECT TOP (1) ConversationId AS id FROM dbo.Conversations WHERE CarId = @carId AND BuyerId = @viewerId;

     SELECT COUNT(*) AS approvedCount FROM dbo.Cars
     WHERE SellerId = (SELECT SellerId FROM dbo.Cars WHERE CarId = @carId) AND Status = 'APPROVED';`,
    { carId, viewerId }
  );
  const row = result.recordsets[0][0];
  if (!row) throw ApiError.notFound('Không tìm thấy tin đăng');

  const isOwner = Boolean(viewer && viewer.id === row.sellerId);
  const isStaff = Boolean(viewer && (viewer.permissions.has(P.CAR_MODERATE) || viewer.permissions.has(P.CAR_MANAGE_ALL)));
  const publicVisible = carStatus.isPubliclyVisible(row.status) && row.sellerStatus === 'ACTIVE' && Boolean(row.inScope);
  if (!publicVisible && !isOwner && !isStaff) throw ApiError.notFound('Tin đăng không tồn tại hoặc đã bị ẩn');

  if (countView && row.status === S.APPROVED && !isOwner) {
    await db.query('UPDATE dbo.Cars SET ViewCount = ViewCount + 1 WHERE CarId = @carId', { carId });
    row.viewCount += 1;
  }

  const rating = result.recordsets[3][0] || {};
  const phone = row.sellerPhone || '';
  const { totalCount, lat, lng, sellerPhone, inScope, ...rest } = row;
  return {
    ...rest,
    price: Number(row.price),
    engineCapacity: row.engineCapacity === null ? null : Number(row.engineCapacity),
    slug: slugify(row.title),
    isFavorite: Boolean(row.isFavorite),
    hiddenByModerator: Boolean(row.hiddenByModerator),
    location: { lat: lat === null ? null : Number(lat), lng: lng === null ? null : Number(lng) },
    images: result.recordsets[1],
    features: result.recordsets[2],
    seller: {
      id: row.sellerId,
      fullName: row.sellerName,
      avatarUrl: row.sellerAvatarUrl,
      // Người bán luôn là showroom TUAN ANH 88: số hotline là thông tin kinh doanh công khai, không che
      phone,
      phoneMasked: false,
      isShowroom: Boolean(row.inScope),
      memberSince: row.sellerSince,
      avgRating: rating.avgRating === null || rating.avgRating === undefined ? null : Number(rating.avgRating),
      reviewCount: rating.reviewCount || 0,
      approvedCount: result.recordsets[6][0].approvedCount,
    },
    viewer: {
      isOwner,
      canEdit: Boolean(viewer && carStatus.canEdit(row.status) && ((isOwner && viewer.permissions.has(P.CAR_MANAGE_OWN)) || viewer.permissions.has(P.CAR_MANAGE_ALL))),
      canModerate: Boolean(viewer && viewer.permissions.has(P.CAR_MODERATE)),
      activeAppointment: result.recordsets[4][0] || null,
      conversationId: result.recordsets[5][0] ? result.recordsets[5][0].id : null,
    },
  };
}

async function compare(ids) {
  const params = {};
  const list = db.inList('id', ids, params);
  const result = await db.query(
    `SELECT ${CARD_SELECT}, c.ExteriorColor AS exteriorColor, c.InteriorColor AS interiorColor, c.Doors AS doors,
            c.EngineCapacity AS engineCapacity, c.OwnerCount AS ownerCount
     ${CARD_FROM}
     WHERE c.CarId IN (${list}) AND c.Status IN ('APPROVED', 'SOLD') AND u.Status = 'ACTIVE' AND ${showroom.publicCarScope('c')};
     SELECT cf.CarId AS carId, f.Name AS name, f.GroupName AS groupName
     FROM dbo.CarFeatures cf JOIN dbo.Features f ON f.FeatureId = cf.FeatureId
     WHERE cf.CarId IN (${list})`,
    params
  );
  const featureRows = result.recordsets[1];
  const cars = result.recordsets[0].map((row) => ({
    ...mapCard(row),
    engineCapacity: row.engineCapacity === null ? null : Number(row.engineCapacity),
    features: featureRows.filter((f) => f.carId === row.id).map((f) => f.name),
  }));
  // giữ đúng thứ tự người dùng chọn
  return ids.map((id) => cars.find((c) => c.id === id)).filter(Boolean);
}

/** Bản đồ xe theo khu vực ở Hà Nội (tâm bản đồ là Hà Nội; xe chưa ghi khu vực đặt ở tâm thành phố) */
async function mapSummary() {
  const result = await db.query(
    `SELECT cd.DistrictId AS districtId, COALESCE(cd.Name, p.Name) AS districtName,
            COALESCE(cd.Latitude, p.Latitude) AS lat, COALESCE(cd.Longitude, p.Longitude) AS lng,
            COUNT(c.CarId) AS carCount, MIN(c.Price) AS minPrice, MAX(c.Price) AS maxPrice
     FROM dbo.Cars c
     JOIN dbo.Provinces p ON p.ProvinceId = c.ProvinceId
     JOIN dbo.Users u ON u.UserId = c.SellerId
     LEFT JOIN dbo.Districts cd ON cd.DistrictId = c.DistrictId
     WHERE c.Status = 'APPROVED' AND u.Status = 'ACTIVE' AND ${showroom.publicCarScope('c')}
     GROUP BY cd.DistrictId, cd.Name, cd.Latitude, cd.Longitude, p.Name, p.Latitude, p.Longitude
     ORDER BY carCount DESC, districtName;
     SELECT TOP (1) Name AS name, Latitude AS lat, Longitude AS lng FROM dbo.Provinces WHERE Slug = @slug;`,
    { slug: SERVICE_AREA.PROVINCE_SLUG }
  );
  const center = result.recordsets[1][0] || { name: SERVICE_AREA.PROVINCE_NAME, lat: 21.0285, lng: 105.8542 };
  return {
    center: { name: center.name, lat: Number(center.lat), lng: Number(center.lng) },
    areas: result.recordsets[0]
      .filter((r) => r.lat !== null && r.lng !== null)
      .map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng), minPrice: Number(r.minPrice), maxPrice: Number(r.maxPrice) })),
  };
}

async function listMine(userId, filters) {
  const params = { userId, offset: (filters.page - 1) * filters.pageSize, pageSize: filters.pageSize };
  const where = ['c.SellerId = @userId'];
  if (filters.status) {
    params.status = filters.status;
    where.push('c.Status = @status');
  }
  const keyword = normalizeSearch(filters.q || '');
  if (keyword) {
    params.kw = `%${escapeLike(keyword)}%`;
    where.push('c.SearchText LIKE @kw');
  }
  const result = await db.query(
    `SELECT ${CARD_SELECT}, c.RejectReason AS rejectReason, c.HiddenByModerator AS hiddenByModerator, c.UpdatedAt AS updatedAt,
       (SELECT COUNT(*) FROM dbo.Favorites f WHERE f.CarId = c.CarId) AS favoriteCount,
       (SELECT COUNT(*) FROM dbo.Appointments a WHERE a.CarId = c.CarId) AS appointmentCount,
       (SELECT COUNT(*) FROM dbo.Appointments a WHERE a.CarId = c.CarId AND a.Status = 'PENDING') AS pendingAppointmentCount,
       (SELECT COUNT(*) FROM dbo.Conversations cv WHERE cv.CarId = c.CarId) AS conversationCount,
       (SELECT COUNT(*) FROM dbo.Transactions t WHERE t.CarId = c.CarId AND t.Status = 'PENDING') AS pendingTransactionCount,
       (SELECT TOP (1) ml.Reason FROM dbo.ModerationLogs ml WHERE ml.CarId = c.CarId ORDER BY ml.CreatedAt DESC, ml.ModerationLogId DESC) AS lastModerationReason,
       COUNT(*) OVER() AS totalCount
     ${CARD_FROM}
     WHERE ${where.join(' AND ')}
     ORDER BY c.UpdatedAt DESC, c.CarId DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
     SELECT Status AS status, COUNT(*) AS total FROM dbo.Cars WHERE SellerId = @userId GROUP BY Status;`,
    params
  );
  const rows = result.recordsets[0];
  const page = pageResult(rows.map((r) => ({ ...mapCard(r), hiddenByModerator: Boolean(r.hiddenByModerator) })), rows.length ? rows[0].totalCount : 0, filters);
  page.statusCounts = Object.fromEntries(result.recordsets[1].map((r) => [r.status, r.total]));
  return page;
}

/** Kiểm tra các khóa tham chiếu và trả về tên hãng, dòng xe, tỉnh để ghép tiêu đề và chuỗi tìm kiếm.
 *  Tỉnh luôn là Hà Nội (gửi tỉnh khác bị từ chối); khu vực phải thuộc Hà Nội. */
async function resolveReferences(input) {
  const data = { ...input, provinceId: await showroom.resolveServiceProvince(input.provinceId) };
  const result = await db.query(
    `SELECT m.Name AS modelName, b.Name AS brandName FROM dbo.Models m JOIN dbo.Brands b ON b.BrandId = m.BrandId
       WHERE m.ModelId = @modelId AND m.IsActive = 1 AND b.IsActive = 1;
     SELECT COUNT(*) AS ok FROM dbo.BodyTypes WHERE BodyTypeId = @bodyTypeId AND IsActive = 1;
     SELECT COUNT(*) AS ok FROM dbo.FuelTypes WHERE FuelTypeId = @fuelTypeId AND IsActive = 1;
     SELECT COUNT(*) AS ok FROM dbo.Transmissions WHERE TransmissionId = @transmissionId AND IsActive = 1;
     SELECT Name AS name FROM dbo.Provinces WHERE ProvinceId = @provinceId;
     SELECT COUNT(*) AS ok, MAX(Name) AS name FROM dbo.Districts WHERE DistrictId = @districtId AND ProvinceId = @provinceId;
     SELECT COUNT(*) AS ok FROM dbo.Wards WHERE WardId = @wardId AND DistrictId = @districtId;`,
    {
      modelId: data.modelId, bodyTypeId: data.bodyTypeId, fuelTypeId: data.fuelTypeId, transmissionId: data.transmissionId,
      provinceId: data.provinceId, districtId: data.districtId || 0, wardId: data.wardId || 0,
    }
  );
  const rs = result.recordsets;
  if (!rs[0][0]) throw ApiError.badRequest('Dòng xe không hợp lệ hoặc đã ngừng sử dụng');
  if (!rs[1][0].ok) throw ApiError.badRequest('Kiểu dáng xe không hợp lệ');
  if (!rs[2][0].ok) throw ApiError.badRequest('Loại nhiên liệu không hợp lệ');
  if (!rs[3][0].ok) throw ApiError.badRequest('Hộp số không hợp lệ');
  if (!rs[4][0]) throw ApiError.badRequest('Tỉnh, thành phố không hợp lệ');
  if (data.districtId && !rs[5][0].ok) throw ApiError.badRequest(`Khu vực không thuộc ${SERVICE_AREA.PROVINCE_NAME}`);
  if (data.wardId && !data.districtId) throw ApiError.badRequest('Vui lòng chọn khu vực trước khi chọn phường, xã');
  if (data.wardId && !rs[6][0].ok) throw ApiError.badRequest('Phường, xã không thuộc khu vực đã chọn');
  if (data.featureIds && data.featureIds.length) {
    const params = {};
    const list = db.inList('f', data.featureIds, params);
    const f = await db.query(`SELECT COUNT(*) AS total FROM dbo.Features WHERE IsActive = 1 AND FeatureId IN (${list})`, params);
    if (f.recordset[0].total !== data.featureIds.length) throw ApiError.badRequest('Danh sách tiện nghi có mục không hợp lệ');
  }
  return {
    brandName: rs[0][0].brandName,
    modelName: rs[0][0].modelName,
    provinceId: data.provinceId,
    provinceName: rs[4][0].name,
    districtName: data.districtId ? rs[5][0].name : null,
  };
}

function carParams(data, refs) {
  const title = (data.title && data.title.trim()) || [refs.brandName, refs.modelName, data.version, data.manufactureYear].filter(Boolean).join(' ');
  return {
    modelId: data.modelId,
    bodyTypeId: data.bodyTypeId,
    fuelTypeId: data.fuelTypeId,
    transmissionId: data.transmissionId,
    title: title.slice(0, 200),
    version: emptyToNull(data.version),
    year: data.manufactureYear,
    mileage: data.mileage,
    price: { type: db.sql.Decimal(18, 2), value: data.price },
    isNegotiable: data.isNegotiable !== false,
    exteriorColor: emptyToNull(data.exteriorColor),
    interiorColor: emptyToNull(data.interiorColor),
    seats: emptyToNull(data.seats),
    doors: emptyToNull(data.doors),
    engineCapacity: { type: db.sql.Decimal(4, 1), value: emptyToNull(data.engineCapacity) },
    origin: data.origin || 'DOMESTIC',
    ownerCount: emptyToNull(data.ownerCount),
    description: emptyToNull(data.description),
    provinceId: refs.provinceId,
    districtId: emptyToNull(data.districtId),
    wardId: emptyToNull(data.wardId),
    addressLine: emptyToNull(data.addressLine),
    searchText: buildCarSearchText({
      title, brandName: refs.brandName, modelName: refs.modelName, version: data.version,
      year: data.manufactureYear, color: data.exteriorColor, districtName: refs.districtName, provinceName: refs.provinceName,
    }),
  };
}

async function notifyModerators(title, content, linkUrl) {
  const result = await db.query(
    `SELECT DISTINCT ur.UserId AS id
     FROM dbo.UserRoles ur
     JOIN dbo.RolePermissions rp ON rp.RoleId = ur.RoleId
     JOIN dbo.Permissions p ON p.PermissionId = rp.PermissionId
     JOIN dbo.Users u ON u.UserId = ur.UserId
     WHERE p.Code = 'car.moderate' AND u.Status = 'ACTIVE'`
  );
  await Promise.all(result.recordset.map((r) => notificationService.notify(r.id, { type: 'CAR_PENDING', title, content, linkUrl })));
}

async function create(user, data, imageUrls, client) {
  // Lớp chặn ở dịch vụ: dù cấu hình quyền có sai, chỉ tài khoản showroom mới tạo được xe
  showroom.assertShowroom(user);
  const status = data.saveAsDraft ? S.DRAFT : S.PENDING;
  if (status === S.PENDING && imageUrls.length === 0) {
    throw ApiError.badRequest('Cần ít nhất 1 ảnh xe để gửi duyệt');
  }
  const refs = await resolveReferences(data);
  const params = { ...carParams(data, refs), sellerId: user.id, status };
  const carId = await db.withTransaction(async (tx) => {
    const inserted = await tx.query(
      `INSERT INTO dbo.Cars (SellerId, ModelId, BodyTypeId, FuelTypeId, TransmissionId, Title, Version, ManufactureYear, Mileage,
         Price, IsNegotiable, ExteriorColor, InteriorColor, Seats, Doors, EngineCapacity, Origin, OwnerCount, Description,
         ProvinceId, DistrictId, WardId, AddressLine, SearchText, Status, SubmittedAt)
       OUTPUT INSERTED.CarId AS id
       VALUES (@sellerId, @modelId, @bodyTypeId, @fuelTypeId, @transmissionId, @title, @version, @year, @mileage,
         @price, @isNegotiable, @exteriorColor, @interiorColor, @seats, @doors, @engineCapacity, @origin, @ownerCount, @description,
         @provinceId, @districtId, @wardId, @addressLine, @searchText, @status,
         CASE WHEN @status = 'PENDING' THEN SYSUTCDATETIME() ELSE NULL END)`,
      params
    );
    const id = inserted.recordset[0].id;
    await replaceFeatures(tx, id, data.featureIds);
    for (let i = 0; i < imageUrls.length; i += 1) {
      await tx.query(
        'INSERT INTO dbo.CarImages (CarId, ImageUrl, IsPrimary, SortOrder) VALUES (@carId, @url, @isPrimary, @sortOrder)',
        { carId: id, url: imageUrls[i], isPrimary: i === 0, sortOrder: i }
      );
    }
    return id;
  });
  await audit.log({ userId: user.id, action: 'CAR_CREATE', entityType: 'Car', entityId: carId, details: { status }, ip: client.ip, userAgent: client.userAgent });
  if (status === S.PENDING) {
    await notifyModerators('Có tin đăng mới chờ duyệt', params.title, '/admin/cars.html?status=PENDING');
  }
  return getOwnership(carId).then((c) => ({ id: carId, status: c.status, title: c.title }));
}

async function replaceFeatures(tx, carId, featureIds = []) {
  await tx.query('DELETE FROM dbo.CarFeatures WHERE CarId = @carId', { carId });
  for (const featureId of featureIds) {
    await tx.query('INSERT INTO dbo.CarFeatures (CarId, FeatureId) VALUES (@carId, @featureId)', { carId, featureId });
  }
}

async function update(carId, user, data, client) {
  const car = await getOwnership(carId);
  const { isOwner } = assertCanManage(car, user);
  if (!carStatus.canEdit(car.status)) throw ApiError.conflict('Tin đã bán không thể chỉnh sửa');

  let nextStatus = car.status;
  if (isOwner) nextStatus = carStatus.statusAfterOwnerEdit(car.status, data.submitForReview !== false);
  if (nextStatus === S.PENDING) {
    const img = await db.query('SELECT COUNT(*) AS total FROM dbo.CarImages WHERE CarId = @carId', { carId });
    if (img.recordset[0].total === 0) throw ApiError.badRequest('Cần ít nhất 1 ảnh xe để gửi duyệt');
  }
  const refs = await resolveReferences(data);
  const params = { ...carParams(data, refs), carId, nextStatus, oldStatus: car.status };
  await db.withTransaction(async (tx) => {
    const updated = await tx.query(
      `UPDATE dbo.Cars SET
         ModelId = @modelId, BodyTypeId = @bodyTypeId, FuelTypeId = @fuelTypeId, TransmissionId = @transmissionId,
         Title = @title, Version = @version, ManufactureYear = @year, Mileage = @mileage, Price = @price,
         IsNegotiable = @isNegotiable, ExteriorColor = @exteriorColor, InteriorColor = @interiorColor, Seats = @seats,
         Doors = @doors, EngineCapacity = @engineCapacity, Origin = @origin, OwnerCount = @ownerCount,
         Description = @description, ProvinceId = @provinceId, DistrictId = @districtId, WardId = @wardId,
         AddressLine = @addressLine, SearchText = @searchText, Status = @nextStatus,
         RejectReason = CASE WHEN @nextStatus = 'REJECTED' THEN RejectReason ELSE NULL END,
         HiddenByModerator = CASE WHEN @nextStatus = 'HIDDEN' THEN HiddenByModerator ELSE 0 END,
         SubmittedAt = CASE WHEN @nextStatus = 'PENDING' AND @oldStatus <> 'PENDING' THEN SYSUTCDATETIME() ELSE SubmittedAt END,
         UpdatedAt = SYSUTCDATETIME()
       WHERE CarId = @carId AND Status = @oldStatus`,
      params
    );
    if (updated.rowsAffected[0] !== 1) throw ApiError.conflict('Tin đăng vừa thay đổi trạng thái, vui lòng tải lại trang');
    await replaceFeatures(tx, carId, data.featureIds);
  });
  await audit.log({ userId: user.id, action: 'CAR_UPDATE', entityType: 'Car', entityId: carId, details: { from: car.status, to: nextStatus }, ip: client.ip, userAgent: client.userAgent });
  if (nextStatus === S.PENDING && car.status !== S.PENDING) {
    await notifyModerators('Có tin đăng chờ duyệt lại', params.title, '/admin/cars.html?status=PENDING');
  }
  return { id: carId, status: nextStatus };
}

async function changeStatusAsOwner(carId, user, client, { check, to, action, message, extraSet = '' }) {
  const car = await getOwnership(carId);
  assertOwner(car, user);
  if (!user.permissions.has(P.CAR_MANAGE_OWN)) throw ApiError.forbidden();
  if (!check(car)) throw ApiError.conflict(message);
  if (to === S.PENDING) {
    const img = await db.query('SELECT COUNT(*) AS total FROM dbo.CarImages WHERE CarId = @carId', { carId });
    if (img.recordset[0].total === 0) throw ApiError.badRequest('Cần ít nhất 1 ảnh xe để gửi duyệt');
  }
  const result = await db.query(
    `UPDATE dbo.Cars SET Status = @to, UpdatedAt = SYSUTCDATETIME() ${extraSet}
     WHERE CarId = @carId AND Status = @from`,
    { to, carId, from: car.status }
  );
  if (result.rowsAffected[0] !== 1) throw ApiError.conflict('Tin đăng vừa thay đổi trạng thái, vui lòng tải lại trang');
  await audit.log({ userId: user.id, action, entityType: 'Car', entityId: carId, details: { from: car.status, to }, ip: client.ip, userAgent: client.userAgent });
  return { car, status: to };
}

async function submit(carId, user, client) {
  const out = await changeStatusAsOwner(carId, user, client, {
    check: (c) => carStatus.canSubmit(c.status),
    to: S.PENDING,
    action: 'CAR_SUBMIT',
    message: 'Chỉ gửi duyệt được tin nháp hoặc tin bị từ chối',
    extraSet: ', SubmittedAt = SYSUTCDATETIME(), RejectReason = NULL',
  });
  await notifyModerators('Có tin đăng mới chờ duyệt', out.car.title, '/admin/cars.html?status=PENDING');
  return { id: carId, status: out.status };
}

async function hide(carId, user, client) {
  const out = await changeStatusAsOwner(carId, user, client, {
    check: (c) => carStatus.canOwnerHide(c.status),
    to: S.HIDDEN,
    action: 'CAR_HIDE',
    message: 'Chỉ ẩn được tin đang hiển thị',
    extraSet: ', HiddenByModerator = 0',
  });
  return { id: carId, status: out.status };
}

async function unhide(carId, user, client) {
  const car = await getOwnership(carId);
  if (car.status === S.HIDDEN && car.hiddenByModerator) {
    throw ApiError.forbidden('Tin bị quản trị viên ẩn. Hãy sửa tin theo góp ý để gửi duyệt lại.');
  }
  const out = await changeStatusAsOwner(carId, user, client, {
    check: (c) => carStatus.canOwnerUnhide(c.status, c.hiddenByModerator),
    to: S.APPROVED,
    action: 'CAR_UNHIDE',
    message: 'Chỉ hiện lại được tin đang ẩn',
  });
  return { id: carId, status: out.status };
}

/** Hủy mọi lịch hẹn còn hiệu lực của xe (khi xe đã bán) và trả về danh sách người mua cần báo */
async function cancelOpenAppointments(tx, carId, sellerId, reason) {
  const result = await tx.query(
    `UPDATE dbo.Appointments
     SET Status = 'CANCELLED', CancelReason = @reason, CancelledBy = @sellerId, CancelledAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
     OUTPUT INSERTED.BuyerId AS buyerId, INSERTED.AppointmentId AS id
     WHERE CarId = @carId AND Status IN ('PENDING', 'CONFIRMED')`,
    { carId, sellerId, reason }
  );
  return result.recordset;
}

async function markSold(carId, user, data, client) {
  const car = await getOwnership(carId);
  assertOwner(car, user);
  if (!carStatus.canMarkSold(car.status, car.hiddenByModerator)) {
    throw ApiError.conflict('Chỉ đánh dấu đã bán được tin đang hiển thị hoặc đang tự ẩn');
  }
  if (data.mode === 'BUYER') {
    if (!user.permissions.has(P.TRANSACTION_CREATE)) throw ApiError.forbidden('Bạn chưa có quyền tạo giao dịch');
    // Bán cho người mua trong hệ thống: tạo giao dịch chờ người mua xác nhận
    const transactionService = require('./transaction.service');
    return transactionService.create(user, { carId, buyerId: data.buyerId, agreedPrice: data.agreedPrice, appointmentId: data.appointmentId, note: data.note }, client);
  }
  const cancelled = await db.withTransaction(async (tx) => {
    const pending = await tx.query("SELECT COUNT(*) AS total FROM dbo.Transactions WHERE CarId = @carId AND Status = 'PENDING'", { carId });
    if (pending.recordset[0].total > 0) throw ApiError.conflict('Xe đang có giao dịch chờ người mua xác nhận, hãy hủy giao dịch đó trước');
    const updated = await tx.query(
      `UPDATE dbo.Cars SET Status = 'SOLD', SoldAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
       WHERE CarId = @carId AND Status = @from`,
      { carId, from: car.status }
    );
    if (updated.rowsAffected[0] !== 1) throw ApiError.conflict('Tin đăng vừa thay đổi trạng thái, vui lòng tải lại trang');
    return cancelOpenAppointments(tx, carId, user.id, 'Xe đã được bán');
  });
  await audit.log({ userId: user.id, action: 'CAR_SOLD', entityType: 'Car', entityId: carId, details: { mode: 'OUTSIDE' }, ip: client.ip, userAgent: client.userAgent });
  for (const a of cancelled) {
    await notificationService.notify(a.buyerId, {
      type: 'APPOINTMENT_CANCELLED', title: 'Lịch hẹn đã bị hủy', content: `Xe ${car.title} đã được bán.`, linkUrl: '/account/appointments.html',
    });
  }
  return { id: carId, status: S.SOLD };
}

async function remove(carId, user, client) {
  const car = await getOwnership(carId);
  assertOwner(car, user);
  if (!carStatus.canDelete(car.status)) throw ApiError.conflict('Chỉ xóa được tin ở trạng thái nháp. Tin khác hãy dùng chức năng ẩn.');
  const images = await db.query('SELECT ImageUrl AS url FROM dbo.CarImages WHERE CarId = @carId', { carId });
  await db.query("DELETE FROM dbo.Cars WHERE CarId = @carId AND Status = 'DRAFT'", { carId });
  await Promise.all(images.recordset.map((i) => deleteUploadedFile(i.url)));
  await audit.log({ userId: user.id, action: 'CAR_DELETE', entityType: 'Car', entityId: carId, ip: client.ip, userAgent: client.userAgent });
}

/* ---------------------- Quản lý ảnh ---------------------- */
async function applyImageChangeStatus(car, isOwner) {
  if (!isOwner) return car.status;
  const next = carStatus.statusAfterOwnerImageChange(car.status);
  if (next !== car.status) {
    await db.query(
      `UPDATE dbo.Cars SET Status = @next, HiddenByModerator = 0, SubmittedAt = SYSUTCDATETIME(), UpdatedAt = SYSUTCDATETIME()
       WHERE CarId = @carId AND Status = @from`,
      { next, carId: car.id, from: car.status }
    );
    await notifyModerators('Có tin đăng chờ duyệt lại', car.title, '/admin/cars.html?status=PENDING');
  }
  return next;
}

async function addImages(carId, user, urls) {
  const car = await getOwnership(carId);
  const { isOwner } = assertCanManage(car, user);
  if (!carStatus.canEdit(car.status)) throw ApiError.conflict('Tin đã bán không thể đổi ảnh');
  const current = await db.query(
    'SELECT COUNT(*) AS total, ISNULL(MAX(SortOrder), -1) AS maxSort, SUM(CASE WHEN IsPrimary = 1 THEN 1 ELSE 0 END) AS primaryCount FROM dbo.CarImages WHERE CarId = @carId',
    { carId }
  );
  const { total, maxSort, primaryCount } = current.recordset[0];
  if (total + urls.length > config.upload.maxCarImages) {
    await Promise.all(urls.map(deleteUploadedFile));
    throw ApiError.badRequest(`Mỗi tin tối đa ${config.upload.maxCarImages} ảnh (hiện có ${total} ảnh)`);
  }
  await db.withTransaction(async (tx) => {
    for (let i = 0; i < urls.length; i += 1) {
      await tx.query(
        'INSERT INTO dbo.CarImages (CarId, ImageUrl, IsPrimary, SortOrder) VALUES (@carId, @url, @isPrimary, @sortOrder)',
        { carId, url: urls[i], isPrimary: !primaryCount && i === 0, sortOrder: maxSort + 1 + i }
      );
    }
  });
  const status = await applyImageChangeStatus(car, isOwner);
  return { images: await listImages(carId), status };
}

async function listImages(carId) {
  const result = await db.query(
    'SELECT ImageId AS id, ImageUrl AS url, IsPrimary AS isPrimary, SortOrder AS sortOrder FROM dbo.CarImages WHERE CarId = @carId ORDER BY IsPrimary DESC, SortOrder, ImageId',
    { carId }
  );
  return result.recordset;
}

async function deleteImage(carId, imageId, user) {
  const car = await getOwnership(carId);
  const { isOwner } = assertCanManage(car, user);
  if (!carStatus.canEdit(car.status)) throw ApiError.conflict('Tin đã bán không thể đổi ảnh');
  const result = await db.query(
    'SELECT ImageId AS id, ImageUrl AS url, IsPrimary AS isPrimary FROM dbo.CarImages WHERE CarId = @carId',
    { carId }
  );
  const image = result.recordset.find((i) => i.id === imageId);
  if (!image) throw ApiError.notFound('Không tìm thấy ảnh');
  if (result.recordset.length === 1 && car.status !== S.DRAFT) {
    throw ApiError.badRequest('Tin đăng cần ít nhất 1 ảnh. Hãy thêm ảnh mới trước khi xóa ảnh này.');
  }
  await db.withTransaction(async (tx) => {
    await tx.query('DELETE FROM dbo.CarImages WHERE ImageId = @imageId AND CarId = @carId', { imageId, carId });
    if (image.isPrimary) {
      await tx.query(
        `UPDATE dbo.CarImages SET IsPrimary = 1
         WHERE ImageId = (SELECT TOP (1) ImageId FROM dbo.CarImages WHERE CarId = @carId ORDER BY SortOrder, ImageId)`,
        { carId }
      );
    }
  });
  await deleteUploadedFile(image.url);
  const status = await applyImageChangeStatus(car, isOwner);
  return { images: await listImages(carId), status };
}

async function setPrimaryImage(carId, imageId, user) {
  const car = await getOwnership(carId);
  assertCanManage(car, user);
  await db.withTransaction(async (tx) => {
    const exists = await tx.query('SELECT COUNT(*) AS total FROM dbo.CarImages WHERE ImageId = @imageId AND CarId = @carId', { imageId, carId });
    if (!exists.recordset[0].total) throw ApiError.notFound('Không tìm thấy ảnh');
    await tx.query('UPDATE dbo.CarImages SET IsPrimary = 0 WHERE CarId = @carId AND IsPrimary = 1', { carId });
    await tx.query('UPDATE dbo.CarImages SET IsPrimary = 1 WHERE ImageId = @imageId AND CarId = @carId', { imageId, carId });
  });
  return listImages(carId);
}

async function reorderImages(carId, imageIds, user) {
  const car = await getOwnership(carId);
  assertCanManage(car, user);
  const current = await listImages(carId);
  const currentIds = current.map((i) => i.id).sort((a, b) => a - b);
  const given = [...imageIds].sort((a, b) => a - b);
  if (currentIds.length !== given.length || currentIds.some((id, i) => id !== given[i])) {
    throw ApiError.badRequest('Danh sách ảnh không khớp với ảnh hiện có của tin');
  }
  await db.withTransaction(async (tx) => {
    for (let i = 0; i < imageIds.length; i += 1) {
      await tx.query('UPDATE dbo.CarImages SET SortOrder = @sortOrder WHERE ImageId = @imageId AND CarId = @carId', { sortOrder: i, imageId: imageIds[i], carId });
    }
  });
  return listImages(carId);
}

/** Người đã đặt lịch hoặc nhắn tin về xe — dùng khi người bán chọn người mua để tạo giao dịch */
async function interestedBuyers(carId, user) {
  const car = await getOwnership(carId);
  assertOwner(car, user);
  const result = await db.query(
    `SELECT u.UserId AS id, u.FullName AS fullName, u.Email AS email, u.Phone AS phone,
            MAX(x.lastAt) AS lastInteractionAt, MAX(x.appointmentId) AS appointmentId,
            MAX(CASE WHEN x.source = 'APPOINTMENT' THEN 1 ELSE 0 END) AS hasAppointment,
            MAX(CASE WHEN x.source = 'MESSAGE' THEN 1 ELSE 0 END) AS hasConversation
     FROM (
       SELECT a.BuyerId AS userId, a.UpdatedAt AS lastAt, a.AppointmentId AS appointmentId, 'APPOINTMENT' AS source
       FROM dbo.Appointments a WHERE a.CarId = @carId AND a.Status IN ('PENDING', 'CONFIRMED', 'COMPLETED')
       UNION ALL
       SELECT cv.BuyerId, cv.CreatedAt, NULL, 'MESSAGE' FROM dbo.Conversations cv WHERE cv.CarId = @carId
     ) x
     JOIN dbo.Users u ON u.UserId = x.userId
     WHERE u.Status = 'ACTIVE' AND u.UserId <> @sellerId
     GROUP BY u.UserId, u.FullName, u.Email, u.Phone
     ORDER BY lastInteractionAt DESC`,
    { carId, sellerId: car.sellerId }
  );
  return result.recordset.map((r) => ({ ...r, hasAppointment: Boolean(r.hasAppointment), hasConversation: Boolean(r.hasConversation) }));
}

/** Dữ liệu tin để điền lại biểu mẫu sửa tin */
async function getForEdit(carId, user) {
  const car = await getOwnership(carId);
  assertCanManage(car, user);
  const result = await db.query(
    `SELECT c.CarId AS id, c.Title AS title, c.ModelId AS modelId, m.BrandId AS brandId, c.BodyTypeId AS bodyTypeId,
            c.FuelTypeId AS fuelTypeId, c.TransmissionId AS transmissionId, c.Version AS version,
            c.ManufactureYear AS manufactureYear, c.Mileage AS mileage, c.Price AS price, c.IsNegotiable AS isNegotiable,
            c.ExteriorColor AS exteriorColor, c.InteriorColor AS interiorColor, c.Seats AS seats, c.Doors AS doors,
            c.EngineCapacity AS engineCapacity, c.Origin AS origin, c.OwnerCount AS ownerCount, c.Description AS description,
            c.ProvinceId AS provinceId, c.DistrictId AS districtId, c.WardId AS wardId, c.AddressLine AS addressLine,
            c.Status AS status, c.RejectReason AS rejectReason, c.HiddenByModerator AS hiddenByModerator, c.SellerId AS sellerId
     FROM dbo.Cars c JOIN dbo.Models m ON m.ModelId = c.ModelId WHERE c.CarId = @carId;
     SELECT FeatureId AS id FROM dbo.CarFeatures WHERE CarId = @carId;`,
    { carId }
  );
  const row = result.recordsets[0][0];
  return {
    ...row,
    price: Number(row.price),
    engineCapacity: row.engineCapacity === null ? null : Number(row.engineCapacity),
    hiddenByModerator: Boolean(row.hiddenByModerator),
    featureIds: result.recordsets[1].map((f) => f.id),
    images: await listImages(carId),
  };
}

module.exports = {
  search, getDetail, compare, mapSummary, listMine, create, update, submit, hide, unhide, markSold, remove,
  addImages, deleteImage, setPrimaryImage, reorderImages, interestedBuyers, getForEdit, getOwnership, getBasics,
  cancelOpenAppointments, notifyModerators, buildSearchWhere, SORTS, CARD_SELECT, CARD_FROM, mapCard,
};
