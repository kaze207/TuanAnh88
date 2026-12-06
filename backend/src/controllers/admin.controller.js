'use strict';
const dashboardService = require('../services/dashboard.service');
const moderationService = require('../services/moderation.service');
const carService = require('../services/car.service');
const userAdmin = require('../services/user-admin.service');
const categoryService = require('../services/category.service');
const reportService = require('../services/report.service');
const reviewService = require('../services/review.service');
const transactionService = require('../services/transaction.service');
const backupService = require('../services/backup.service');
const logService = require('../services/log.service');
const ApiError = require('../utils/ApiError');
const { categoryBody } = require('../validators/admin.validator');
const { clientInfo } = require('../utils/http');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

exports.dashboard = async (req, res) => ok(res, await dashboardService.overview());

/* ---------- Kiểm duyệt tin ---------- */
exports.carQueue = async (req, res) => ok(res, await moderationService.queue(req.valid.query));
exports.carDetail = async (req, res) => {
  const [car, history] = await Promise.all([
    carService.getDetail(req.valid.params.id, req.user, { countView: false }),
    moderationService.history(req.valid.params.id),
  ]);
  ok(res, { car, history });
};
const moderate = (action) => async (req, res) => {
  const reason = req.valid.body ? req.valid.body.reason : null;
  ok(res, await moderationService.moderate(req.valid.params.id, req.user, action, reason, clientInfo(req)));
};
exports.approveCar = moderate('APPROVE');
exports.rejectCar = moderate('REJECT');
exports.hideCar = moderate('HIDE');
exports.unhideCar = moderate('UNHIDE');

/* ---------- Tài khoản và phân quyền ---------- */
exports.users = async (req, res) => ok(res, await userAdmin.list(req.valid.query));
exports.userDetail = async (req, res) => ok(res, await userAdmin.detail(req.valid.params.id));
exports.lockUser = async (req, res) => ok(res, await userAdmin.setLock(req.valid.params.id, req.user, true, req.valid.body.reason, clientInfo(req)));
exports.unlockUser = async (req, res) => ok(res, await userAdmin.setLock(req.valid.params.id, req.user, false, null, clientInfo(req)));
exports.assignRoles = async (req, res) => ok(res, await userAdmin.assignRoles(req.valid.params.id, req.user, req.valid.body.roles, clientInfo(req)));
exports.roles = async (req, res) => ok(res, await userAdmin.rolesWithPermissions());
exports.setRolePermissions = async (req, res) => ok(res, await userAdmin.setRolePermissions(req.valid.params.id, req.user, req.valid.body.permissionIds, clientInfo(req)));

/* ---------- Danh mục ---------- */
function categoryData(req) {
  const schema = categoryBody[req.params.type];
  if (!schema) throw ApiError.notFound('Loại danh mục không tồn tại');
  const { error, value } = schema.validate(req.body || {}, { abortEarly: false, stripUnknown: true });
  if (error) throw ApiError.badRequest(error.details[0].message, error.details.map((d) => ({ field: d.path.join('.'), message: d.message })));
  return value;
}
exports.categories = async (req, res) => ok(res, { items: await categoryService.list(req.params.type) });
exports.createCategory = async (req, res) => ok(res, await categoryService.create(req.params.type, categoryData(req), req.user, clientInfo(req)), 201);
exports.updateCategory = async (req, res) => ok(res, await categoryService.update(req.params.type, req.valid.params.id, categoryData(req), req.user, clientInfo(req)));
exports.deleteCategory = async (req, res) => {
  await categoryService.remove(req.params.type, req.valid.params.id, req.user, clientInfo(req));
  ok(res, { deleted: true });
};

/* ---------- Báo cáo vi phạm ---------- */
exports.reports = async (req, res) => ok(res, await reportService.adminList(req.valid.query));
exports.processReport = async (req, res) => ok(res, await reportService.processReport(req.valid.params.id, req.user, req.valid.body, clientInfo(req)));

/* ---------- Giao dịch ---------- */
exports.transactions = async (req, res) => ok(res, await logService.transactions(req.valid.query));
exports.transactionHistory = async (req, res) => ok(res, { items: await transactionService.history(req.valid.params.id, req.user) });
exports.cancelTransaction = async (req, res) => ok(res, await transactionService.cancel(req.valid.params.id, req.user, req.valid.body.reason, clientInfo(req), { asAdmin: true }));

/* ---------- Đánh giá ---------- */
exports.reviews = async (req, res) => ok(res, await reviewService.adminList(req.valid.query));
exports.hideReview = async (req, res) => {
  await reviewService.setHidden(req.valid.params.id, true, req.user, clientInfo(req));
  ok(res, { hidden: true });
};
exports.unhideReview = async (req, res) => {
  await reviewService.setHidden(req.valid.params.id, false, req.user, clientInfo(req));
  ok(res, { hidden: false });
};

/* ---------- Nhật ký ---------- */
exports.auditLogs = async (req, res) => ok(res, await logService.auditLogs(req.valid.query));
exports.moderationLogs = async (req, res) => ok(res, await logService.moderationLogs(req.valid.query));

/* ---------- Sao lưu ---------- */
exports.backup = async (req, res) => {
  try {
    ok(res, await backupService.runBackup({ userId: req.user.id, reason: 'manual' }));
  } catch (err) {
    throw new ApiError(500, `Sao lưu thất bại: ${err.message}. Kiểm tra BACKUP_DIR (thư mục trên máy chạy SQL Server) và quyền sao lưu.`, 'BACKUP_FAILED');
  }
};
