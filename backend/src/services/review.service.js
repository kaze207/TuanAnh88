'use strict';
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const notificationService = require('./notification.service');
const audit = require('./audit.service');

/** Chỉ người mua của giao dịch ĐÃ HOÀN THÀNH mới được đánh giá người bán, mỗi giao dịch một lần */
async function create(user, { transactionId, rating, comment }, client) {
  const result = await db.query(
    `SELECT t.TransactionId AS id, t.BuyerId AS buyerId, t.Status AS status, c.SellerId AS sellerId, c.Title AS carTitle,
            (SELECT COUNT(*) FROM dbo.Reviews r WHERE r.TransactionId = t.TransactionId) AS reviewCount
     FROM dbo.Transactions t JOIN dbo.Cars c ON c.CarId = t.CarId WHERE t.TransactionId = @transactionId`,
    { transactionId }
  );
  const t = result.recordset[0];
  if (!t) throw ApiError.notFound('Không tìm thấy giao dịch');
  if (t.buyerId !== user.id) throw ApiError.forbidden('Chỉ người mua của giao dịch mới được đánh giá');
  if (t.status !== 'COMPLETED') throw ApiError.conflict('Chỉ đánh giá được sau khi giao dịch đã hoàn thành', 'TRANSACTION_NOT_COMPLETED');
  if (t.reviewCount > 0) throw ApiError.conflict('Bạn đã đánh giá giao dịch này rồi', 'ALREADY_REVIEWED');
  const inserted = await db.query(
    `INSERT INTO dbo.Reviews (TransactionId, Rating, Comment) OUTPUT INSERTED.ReviewId AS id
     VALUES (@transactionId, @rating, @comment)`,
    { transactionId, rating, comment: comment || null }
  );
  await notificationService.notify(t.sellerId, {
    type: 'REVIEW_NEW', title: 'Bạn nhận được đánh giá mới',
    content: `${user.fullName} đánh giá ${rating} sao cho giao dịch xe ${t.carTitle}.`, linkUrl: `/seller-profile.html?id=${t.sellerId}`,
  });
  await audit.log({ userId: user.id, action: 'REVIEW_CREATE', entityType: 'Review', entityId: inserted.recordset[0].id, ip: client.ip, userAgent: client.userAgent });
  return { id: inserted.recordset[0].id };
}

async function listForSeller(sellerId, { page, pageSize }) {
  const result = await db.query(
    `SELECT r.ReviewId AS id, r.Rating AS rating, r.Comment AS comment, r.CreatedAt AS createdAt,
            u.FullName AS reviewerName, u.AvatarUrl AS reviewerAvatarUrl, c.Title AS carTitle,
            COUNT(*) OVER() AS totalCount
     FROM dbo.Reviews r
     JOIN dbo.Transactions t ON t.TransactionId = r.TransactionId
     JOIN dbo.Cars c ON c.CarId = t.CarId
     JOIN dbo.Users u ON u.UserId = t.BuyerId
     WHERE c.SellerId = @sellerId AND r.IsHidden = 0
     ORDER BY r.CreatedAt DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;
     SELECT CAST(AVG(CAST(r.Rating AS DECIMAL(5,2))) AS DECIMAL(3,2)) AS avgRating, COUNT(r.ReviewId) AS total,
            SUM(CASE WHEN r.Rating = 5 THEN 1 ELSE 0 END) AS star5, SUM(CASE WHEN r.Rating = 4 THEN 1 ELSE 0 END) AS star4,
            SUM(CASE WHEN r.Rating = 3 THEN 1 ELSE 0 END) AS star3, SUM(CASE WHEN r.Rating = 2 THEN 1 ELSE 0 END) AS star2,
            SUM(CASE WHEN r.Rating = 1 THEN 1 ELSE 0 END) AS star1
     FROM dbo.Reviews r JOIN dbo.Transactions t ON t.TransactionId = r.TransactionId JOIN dbo.Cars c ON c.CarId = t.CarId
     WHERE c.SellerId = @sellerId AND r.IsHidden = 0;`,
    { sellerId, offset: (page - 1) * pageSize, pageSize }
  );
  const rows = result.recordsets[0];
  const summary = result.recordsets[1][0];
  const out = pageResult(rows.map(({ totalCount, ...r }) => r), rows.length ? rows[0].totalCount : 0, { page, pageSize });
  out.summary = {
    avgRating: summary.avgRating === null ? null : Number(summary.avgRating),
    total: summary.total,
    distribution: { 5: summary.star5 || 0, 4: summary.star4 || 0, 3: summary.star3 || 0, 2: summary.star2 || 0, 1: summary.star1 || 0 },
  };
  return out;
}

async function adminList({ hidden, page, pageSize }) {
  const params = { offset: (page - 1) * pageSize, pageSize };
  let where = '1 = 1';
  if (hidden === 'hidden') where = 'r.IsHidden = 1';
  if (hidden === 'visible') where = 'r.IsHidden = 0';
  const result = await db.query(
    `SELECT r.ReviewId AS id, r.Rating AS rating, r.Comment AS comment, r.IsHidden AS isHidden, r.CreatedAt AS createdAt,
            buyer.FullName AS reviewerName, seller.UserId AS sellerId, seller.FullName AS sellerName, c.CarId AS carId, c.Title AS carTitle,
            COUNT(*) OVER() AS totalCount
     FROM dbo.Reviews r
     JOIN dbo.Transactions t ON t.TransactionId = r.TransactionId
     JOIN dbo.Cars c ON c.CarId = t.CarId
     JOIN dbo.Users buyer ON buyer.UserId = t.BuyerId
     JOIN dbo.Users seller ON seller.UserId = c.SellerId
     WHERE ${where}
     ORDER BY r.CreatedAt DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    params
  );
  const rows = result.recordset;
  return pageResult(rows.map(({ totalCount, ...r }) => r), rows.length ? rows[0].totalCount : 0, { page, pageSize });
}

async function setHidden(reviewId, hidden, admin, client) {
  const result = await db.query(
    'UPDATE dbo.Reviews SET IsHidden = @hidden, UpdatedAt = SYSUTCDATETIME() WHERE ReviewId = @id',
    { id: reviewId, hidden }
  );
  if (result.rowsAffected[0] !== 1) throw ApiError.notFound('Không tìm thấy đánh giá');
  await audit.log({ userId: admin.id, action: hidden ? 'REVIEW_HIDE' : 'REVIEW_UNHIDE', entityType: 'Review', entityId: reviewId, ip: client.ip, userAgent: client.userAgent });
}

module.exports = { create, listForSeller, adminList, setHidden };
