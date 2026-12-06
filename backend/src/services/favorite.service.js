'use strict';
const db = require('../config/database');
const ApiError = require('../utils/ApiError');
const { pageResult } = require('../utils/http');
const { CARD_SELECT, CARD_FROM, mapCard } = require('./car.service');

async function list(userId, { page, pageSize }) {
  const result = await db.query(
    `SELECT ${CARD_SELECT}, f.CreatedAt AS favoritedAt, 1 AS isFavorite, COUNT(*) OVER() AS totalCount
     ${CARD_FROM}
     JOIN dbo.Favorites f ON f.CarId = c.CarId AND f.UserId = @userId
     ORDER BY f.CreatedAt DESC
     OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`,
    { userId, offset: (page - 1) * pageSize, pageSize }
  );
  const rows = result.recordset;
  return pageResult(rows.map(mapCard), rows.length ? rows[0].totalCount : 0, { page, pageSize });
}

async function ids(userId) {
  const result = await db.query('SELECT CarId AS id FROM dbo.Favorites WHERE UserId = @userId', { userId });
  return result.recordset.map((r) => r.id);
}

async function add(userId, carId) {
  const car = await db.query("SELECT Status AS status FROM dbo.Cars WHERE CarId = @carId", { carId });
  if (!car.recordset[0]) throw ApiError.notFound('Không tìm thấy xe');
  if (!['APPROVED', 'SOLD'].includes(car.recordset[0].status)) throw ApiError.conflict('Tin đăng này hiện không thể lưu');
  await db.query(
    `IF NOT EXISTS (SELECT 1 FROM dbo.Favorites WHERE UserId = @userId AND CarId = @carId)
       INSERT INTO dbo.Favorites (UserId, CarId) VALUES (@userId, @carId)`,
    { userId, carId }
  );
  return { carId, isFavorite: true };
}

async function remove(userId, carId) {
  await db.query('DELETE FROM dbo.Favorites WHERE UserId = @userId AND CarId = @carId', { userId, carId });
  return { carId, isFavorite: false };
}

module.exports = { list, ids, add, remove };
