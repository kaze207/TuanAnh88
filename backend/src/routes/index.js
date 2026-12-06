'use strict';
/**
 * Danh sách API. Mỗi đường dẫn khai báo rõ quyền cần có (requirePermission) ngay tại đây
 * để dễ kiểm tra: người dùng thường không thể gọi API quản trị dù biết địa chỉ.
 */
const express = require('express');
const { asyncHandler: h } = require('../utils/http');
const { validate } = require('../middleware/validate');
const { requireAuth, requirePermission, requireAnyPermission, hasPermission } = require('../middleware/auth');
const { imageUpload } = require('../middleware/upload');
const limiters = require('../middleware/rateLimiters');
const ApiError = require('../utils/ApiError');
const { config } = require('../config/env');
const { PERMISSIONS: P } = require('../config/constants');

const authV = require('../validators/auth.validator');
const carV = require('../validators/car.validator');
const v = require('../validators/common.validator');

const auth = require('../controllers/auth.controller');
const car = require('../controllers/car.controller');
const user = require('../controllers/user.controller');
const it = require('../controllers/interaction.controller');
const pub = require('../controllers/public.controller');
const adminRoutes = require('./admin.routes');

const router = express.Router();

/** Trường gửi dạng multipart là chuỗi: đổi chuỗi JSON (ví dụ "[1,2]") thành mảng trước khi kiểm tra */
const parseJsonFields = (fields) => (req, res, next) => {
  for (const f of fields) {
    if (typeof req.body[f] === 'string') {
      try {
        req.body[f] = req.body[f] ? JSON.parse(req.body[f]) : [];
      } catch (err) {
        return next(ApiError.badRequest(`Trường ${f} không đúng định dạng`));
      }
    }
  }
  return next();
};

/* ---------- Hệ thống & công khai ---------- */
router.get('/health', h(pub.health));
router.get('/market/stats', h(pub.marketStats));
router.get('/market/estimate', h(pub.marketEstimate));
router.post('/chatbot', limiters.chatbotLimiter, validate(v.chatbot), h(pub.chatbot));

/* ---------- 1. Xác thực ---------- */
router.get('/auth/csrf', auth.csrf);
router.get('/auth/me', auth.me);
router.post('/auth/register', limiters.registerLimiter, validate(authV.register), h(auth.register));
router.post('/auth/login', limiters.loginLimiter, validate(authV.login), h(auth.login));
router.post('/auth/logout', h(auth.logout));
router.post('/auth/change-password', requireAuth, limiters.passwordLimiter, validate(authV.changePassword), h(auth.changePassword));
router.post('/auth/forgot-password', limiters.passwordLimiter, validate(authV.forgotPassword), h(auth.forgotPassword));
router.post('/auth/reset-password', limiters.passwordLimiter, validate(authV.resetPassword), h(auth.resetPassword));

/* ---------- Danh mục ---------- */
router.get('/catalog', h(user.catalog));
router.get('/catalog/provinces/:id/districts', validate(v.idParam, 'params'), h(user.districts));
router.get('/catalog/districts/:id/wards', validate(v.idParam, 'params'), h(user.wards));

/* ---------- 2. Người dùng ---------- */
router.get('/users/me', requireAuth, h(user.getProfile));
router.put('/users/me', requireAuth, validate(v.profile), h(user.updateProfile));
router.post('/users/me/avatar', requireAuth, limiters.writeLimiter, imageUpload('avatar', 1), h(user.uploadAvatar));
router.get('/users/me/badges', requireAuth, h(user.badges));
router.get('/users/me/activity', requireAuth, h(user.activity));
router.get('/showroom', h(user.showroom));
router.get('/users/:id/public', validate(v.idParam, 'params'), h(user.publicProfile));
router.get('/users/:id/reviews', validate(v.idParam, 'params'), h(user.sellerReviews));

/* ---------- 3 & 4. Tin đăng, tìm kiếm, lọc ---------- */
const canManageCar = requireAnyPermission(P.CAR_MANAGE_OWN, P.CAR_MANAGE_ALL);
const idParam = validate(v.idParam, 'params');
router.get('/cars', validate(carV.searchCars, 'query'), h(car.search));
router.get('/cars/compare', validate(carV.compare, 'query'), h(car.compare));
router.get('/cars/map-summary', h(car.mapSummary));
router.get('/cars/mine', requirePermission(P.CAR_MANAGE_OWN), validate(carV.myCars, 'query'), h(car.mine));
router.post('/cars', requirePermission(P.CAR_CREATE), limiters.writeLimiter, imageUpload('images', config.upload.maxCarImages),
  parseJsonFields(['featureIds']), validate(carV.createCar), h(car.create));
router.get('/cars/:id', idParam, h(car.detail));
router.get('/cars/:id/similar', idParam, h(car.similar));
router.get('/cars/:id/edit', canManageCar, idParam, h(car.getForEdit));
router.get('/cars/:id/interested-buyers', requirePermission(P.TRANSACTION_CREATE), idParam, h(car.interestedBuyers));
router.put('/cars/:id', canManageCar, idParam, validate(carV.updateCar), h(car.update));
router.delete('/cars/:id', requirePermission(P.CAR_MANAGE_OWN), idParam, h(car.remove));
router.post('/cars/:id/submit', requirePermission(P.CAR_MANAGE_OWN), idParam, h(car.submit));
router.post('/cars/:id/hide', requirePermission(P.CAR_MANAGE_OWN), idParam, h(car.hide));
router.post('/cars/:id/unhide', requirePermission(P.CAR_MANAGE_OWN), idParam, h(car.unhide));
router.post('/cars/:id/sold', requirePermission(P.CAR_MANAGE_OWN), idParam, validate(carV.markSold), h(car.markSold));
router.post('/cars/:id/images', canManageCar, idParam, limiters.writeLimiter, imageUpload('images', config.upload.maxCarImages), h(car.addImages));
router.delete('/cars/:id/images/:imageId', canManageCar, idParam, h(car.deleteImage));
router.patch('/cars/:id/images/:imageId/primary', canManageCar, idParam, h(car.setPrimaryImage));
router.put('/cars/:id/images/order', canManageCar, idParam, validate(carV.imageOrder), h(car.reorderImages));

/* ---------- 5. Yêu thích ---------- */
router.get('/favorites', requirePermission(P.FAVORITE_USE), validate(v.paging, 'query'), h(user.favorites));
router.get('/favorites/ids', requirePermission(P.FAVORITE_USE), h(user.favoriteIds));
router.post('/favorites/:carId', requirePermission(P.FAVORITE_USE), validate(v.carIdParam, 'params'), h(user.addFavorite));
router.delete('/favorites/:carId', requirePermission(P.FAVORITE_USE), validate(v.carIdParam, 'params'), h(user.removeFavorite));

/* ---------- Thông báo ---------- */
router.get('/notifications', requireAuth, validate(v.notificationList, 'query'), h(user.notifications));
router.post('/notifications/read-all', requireAuth, h(user.readAllNotifications));
router.post('/notifications/:id/read', requireAuth, idParam, h(user.readNotification));

/* ---------- 6. Đặt lịch xem xe ---------- */
const sellerViewGuard = (req, res, next) => (
  req.valid.query.role === 'seller' && !hasPermission(req.user, P.APPOINTMENT_HANDLE) ? next(ApiError.forbidden()) : next()
);
router.post('/appointments', requirePermission(P.APPOINTMENT_BOOK), limiters.writeLimiter, validate(v.appointmentCreate), h(it.createAppointment));
router.get('/appointments', requireAuth, validate(v.appointmentList, 'query'), sellerViewGuard, h(it.listAppointments));
router.post('/appointments/:id/confirm', requirePermission(P.APPOINTMENT_HANDLE), idParam, h(it.confirmAppointment));
router.post('/appointments/:id/reject', requirePermission(P.APPOINTMENT_HANDLE), idParam, validate(v.reason()), h(it.rejectAppointment));
router.post('/appointments/:id/cancel', requireAuth, idParam, validate(v.reason()), h(it.cancelAppointment));
router.post('/appointments/:id/complete', requirePermission(P.APPOINTMENT_HANDLE), idParam, h(it.completeAppointment));

/* ---------- 7. Nhắn tin ---------- */
router.get('/conversations', requirePermission(P.MESSAGE_USE), h(it.listConversations));
router.post('/conversations', requirePermission(P.MESSAGE_USE), limiters.messageLimiter, validate(v.conversationStart), h(it.startConversation));
router.get('/conversations/:id/messages', requirePermission(P.MESSAGE_USE), idParam, validate(v.messageList, 'query'), h(it.listMessages));
router.post('/conversations/:id/messages', requirePermission(P.MESSAGE_USE), idParam, limiters.messageLimiter, validate(v.messageSend), h(it.sendMessage));
router.post('/conversations/:id/read', requirePermission(P.MESSAGE_USE), idParam, h(it.markConversationRead));

/* ---------- Giao dịch ---------- */
const sellerTxGuard = (req, res, next) => (
  req.valid.query.role === 'seller' && !hasPermission(req.user, P.TRANSACTION_CREATE) ? next(ApiError.forbidden()) : next()
);
router.get('/transactions', requireAuth, validate(v.transactionList, 'query'), sellerTxGuard, h(it.listTransactions));
router.get('/transactions/:id/history', requireAuth, idParam, h(it.transactionHistory));
router.post('/transactions/:id/confirm', requireAuth, idParam, h(it.confirmTransaction));
router.post('/transactions/:id/cancel', requireAuth, idParam, validate(v.reason()), h(it.cancelTransaction));

/* ---------- 8. Đánh giá ---------- */
router.post('/reviews', requirePermission(P.REVIEW_WRITE), limiters.writeLimiter, validate(v.reviewCreate), h(it.createReview));

/* ---------- 9. Báo cáo vi phạm ---------- */
router.post('/reports', requirePermission(P.REPORT_WRITE), limiters.writeLimiter, validate(v.reportCreate), h(it.createReport));
router.get('/reports/mine', requireAuth, h(it.myReports));

/* ---------- 10. Quản trị ---------- */
router.use('/admin', adminRoutes);

module.exports = router;
