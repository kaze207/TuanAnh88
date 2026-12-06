'use strict';
const db = require('../config/database');

/** Tạo danh sách 6 tháng gần nhất dạng yyyy-MM theo giờ Việt Nam */
function lastMonths(count = 6, now = new Date()) {
  const vn = new Date(now.getTime() + 7 * 3600000);
  const list = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth() - i, 1));
    list.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return list;
}

function fillSeries(months, rows) {
  const map = Object.fromEntries(rows.map((r) => [r.ym, Number(r.total)]));
  return months.map((m) => map[m] || 0);
}

async function overview() {
  const months = lastMonths(6);
  const [y, m] = months[0].split('-').map(Number);
  // Mốc đầu tháng đầu tiên theo giờ Việt Nam, đổi về UTC
  const since = new Date(Date.UTC(y, m - 1, 1) - 7 * 3600000);
  const result = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM dbo.Users) AS totalUsers,
       (SELECT COUNT(*) FROM dbo.Users WHERE Status = 'LOCKED') AS lockedUsers,
       (SELECT COUNT(*) FROM dbo.Users WHERE CreatedAt >= DATEADD(DAY, -30, SYSUTCDATETIME())) AS newUsers30d,
       (SELECT COUNT(*) FROM dbo.Cars WHERE Status = 'APPROVED') AS activeCars,
       (SELECT COUNT(*) FROM dbo.Cars WHERE Status = 'PENDING') AS pendingCars,
       (SELECT COUNT(*) FROM dbo.Cars WHERE Status = 'SOLD') AS soldCars,
       (SELECT COUNT(*) FROM dbo.Reports WHERE Status IN ('PENDING', 'PROCESSING')) AS openReports,
       (SELECT COUNT(*) FROM dbo.Appointments WHERE Status IN ('PENDING', 'CONFIRMED')) AS openAppointments,
       (SELECT COUNT(*) FROM dbo.Transactions WHERE Status = 'COMPLETED') AS completedTransactions,
       (SELECT COUNT(*) FROM dbo.Transactions WHERE Status = 'PENDING') AS pendingTransactions,
       (SELECT ISNULL(SUM(AgreedPrice), 0) FROM dbo.Transactions WHERE Status = 'COMPLETED') AS transactionValue,
       (SELECT ISNULL(SUM(CAST(ViewCount AS BIGINT)), 0) FROM dbo.Cars) AS totalViews,
       (SELECT COUNT(*) FROM dbo.Messages WHERE CreatedAt >= DATEADD(DAY, -30, SYSUTCDATETIME())) AS messages30d;

     SELECT Status AS status, COUNT(*) AS total FROM dbo.Cars GROUP BY Status;

     SELECT CONVERT(CHAR(7), DATEADD(HOUR, 7, CreatedAt), 126) AS ym, COUNT(*) AS total
     FROM dbo.Users WHERE CreatedAt >= @since GROUP BY CONVERT(CHAR(7), DATEADD(HOUR, 7, CreatedAt), 126);

     SELECT CONVERT(CHAR(7), DATEADD(HOUR, 7, CreatedAt), 126) AS ym, COUNT(*) AS total
     FROM dbo.Cars WHERE CreatedAt >= @since AND Status <> 'DRAFT' GROUP BY CONVERT(CHAR(7), DATEADD(HOUR, 7, CreatedAt), 126);

     SELECT CONVERT(CHAR(7), DATEADD(HOUR, 7, CompletedAt), 126) AS ym, COUNT(*) AS total
     FROM dbo.Transactions WHERE Status = 'COMPLETED' AND CompletedAt >= @since GROUP BY CONVERT(CHAR(7), DATEADD(HOUR, 7, CompletedAt), 126);

     SELECT TOP (8) b.Name AS name, COUNT(*) AS total
     FROM dbo.Cars c JOIN dbo.Models m ON m.ModelId = c.ModelId JOIN dbo.Brands b ON b.BrandId = m.BrandId
     WHERE c.Status = 'APPROVED' GROUP BY b.Name ORDER BY total DESC, b.Name;

     SELECT TOP (8) COALESCE(d.Name, N'Chưa ghi khu vực') AS name, COUNT(*) AS total
     FROM dbo.Cars c LEFT JOIN dbo.Districts d ON d.DistrictId = c.DistrictId
     WHERE c.Status = 'APPROVED' GROUP BY d.Name ORDER BY total DESC, name;

     SELECT TOP (6) c.CarId AS id, c.Title AS title, c.Price AS price, c.SubmittedAt AS submittedAt, u.FullName AS sellerName
     FROM dbo.Cars c JOIN dbo.Users u ON u.UserId = c.SellerId
     WHERE c.Status = 'PENDING' ORDER BY c.SubmittedAt ASC;

     SELECT TOP (8) a.Action AS action, a.EntityType AS entityType, a.EntityId AS entityId, a.CreatedAt AS createdAt, u.FullName AS userName
     FROM dbo.AuditLogs a LEFT JOIN dbo.Users u ON u.UserId = a.UserId
     WHERE a.Action NOT IN ('LOGIN_SUCCESS', 'LOGOUT')
     ORDER BY a.CreatedAt DESC;`,
    { since }
  );
  const rs = result.recordsets;
  const totals = rs[0][0];
  return {
    totals: { ...totals, transactionValue: Number(totals.transactionValue), totalViews: Number(totals.totalViews) },
    carsByStatus: Object.fromEntries(rs[1].map((r) => [r.status, r.total])),
    monthly: {
      months,
      users: fillSeries(months, rs[2]),
      cars: fillSeries(months, rs[3]),
      transactions: fillSeries(months, rs[4]),
    },
    topBrands: rs[5],
    // Khu vực trong Hà Nội có nhiều xe đang bán nhất
    topDistricts: rs[6],
    pendingCars: rs[7].map((r) => ({ ...r, price: Number(r.price) })),
    recentActivity: rs[8],
  };
}

module.exports = { overview, lastMonths, fillSeries };
