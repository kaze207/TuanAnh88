'use strict';
/**
 * API khu vực quản trị. Chặn hai lớp:
 *  1) Cả nhóm /api/admin bắt buộc đăng nhập + quyền admin.access (người dùng thường nhận 403).
 *  2) Từng đường dẫn yêu cầu thêm quyền cụ thể (Nhân viên chỉ làm được phần được cấp).
 */
const express = require('express');
const { asyncHandler: h } = require('../utils/http');
const { validate } = require('../middleware/validate');
const { requireAuth, requirePermission: can, requireAnyPermission } = require('../middleware/auth');
const { PERMISSIONS: P } = require('../config/constants');
const a = require('../validators/admin.validator');
const v = require('../validators/common.validator');
const admin = require('../controllers/admin.controller');

const router = express.Router();
const idParam = validate(v.idParam, 'params');
const typeParam = validate(a.categoryType.keys({ id: v.idParam.extract('id').optional() }), 'params');

router.use(requireAuth, can(P.ADMIN_ACCESS));

router.get('/dashboard', can(P.DASHBOARD_VIEW), h(admin.dashboard));

// Kiểm duyệt tin đăng
router.get('/cars', can(P.CAR_MODERATE), validate(a.carQueue, 'query'), h(admin.carQueue));
router.get('/cars/:id', can(P.CAR_MODERATE), idParam, h(admin.carDetail));
router.post('/cars/:id/approve', can(P.CAR_MODERATE), idParam, h(admin.approveCar));
router.post('/cars/:id/reject', can(P.CAR_MODERATE), idParam, validate(a.moderateReason), h(admin.rejectCar));
router.post('/cars/:id/hide', can(P.CAR_MODERATE), idParam, validate(a.moderateReason), h(admin.hideCar));
router.post('/cars/:id/unhide', can(P.CAR_MODERATE), idParam, h(admin.unhideCar));

// Tài khoản và phân quyền
router.get('/users', can(P.USER_VIEW), validate(a.userList, 'query'), h(admin.users));
router.get('/users/:id', can(P.USER_VIEW), idParam, h(admin.userDetail));
router.post('/users/:id/lock', can(P.USER_MANAGE), idParam, validate(a.lockUser), h(admin.lockUser));
router.post('/users/:id/unlock', can(P.USER_MANAGE), idParam, h(admin.unlockUser));
router.put('/users/:id/roles', can(P.ROLE_ASSIGN), idParam, validate(a.assignRoles), h(admin.assignRoles));
router.get('/roles', can(P.ROLE_ASSIGN), h(admin.roles));
router.put('/roles/:id/permissions', can(P.ROLE_ASSIGN), idParam, validate(a.rolePermissions), h(admin.setRolePermissions));

// Danh mục xe
router.get('/categories/:type', can(P.CATEGORY_MANAGE), typeParam, h(admin.categories));
router.post('/categories/:type', can(P.CATEGORY_MANAGE), typeParam, h(admin.createCategory));
router.put('/categories/:type/:id', can(P.CATEGORY_MANAGE), typeParam, idParam, h(admin.updateCategory));
router.delete('/categories/:type/:id', can(P.CATEGORY_MANAGE), typeParam, idParam, h(admin.deleteCategory));

// Báo cáo vi phạm
router.get('/reports', can(P.REPORT_VIEW), validate(a.reportList, 'query'), h(admin.reports));
router.post('/reports/:id/process', can(P.REPORT_PROCESS), idParam, validate(a.processReport), h(admin.processReport));

// Giao dịch
router.get('/transactions', can(P.TRANSACTION_VIEW), validate(a.transactionList, 'query'), h(admin.transactions));
router.get('/transactions/:id/history', can(P.TRANSACTION_VIEW), idParam, h(admin.transactionHistory));
router.post('/transactions/:id/cancel', can(P.TRANSACTION_MANAGE), idParam, validate(v.reason(5)), h(admin.cancelTransaction));

// Đánh giá
router.get('/reviews', can(P.REVIEW_MODERATE), validate(a.reviewList, 'query'), h(admin.reviews));
router.post('/reviews/:id/hide', can(P.REVIEW_MODERATE), idParam, h(admin.hideReview));
router.post('/reviews/:id/unhide', can(P.REVIEW_MODERATE), idParam, h(admin.unhideReview));

// Nhật ký
router.get('/logs/audit', can(P.LOG_VIEW), validate(a.logList, 'query'), h(admin.auditLogs));
router.get('/logs/moderation', requireAnyPermission(P.LOG_VIEW, P.CAR_MODERATE), validate(a.logList, 'query'), h(admin.moderationLogs));

// Sao lưu
router.post('/backup', can(P.SYSTEM_BACKUP), h(admin.backup));

module.exports = router;
