'use strict';
const userService = require('../services/user.service');
const reviewService = require('../services/review.service');
const carService = require('../services/car.service');
const catalogService = require('../services/catalog.service');
const favoriteService = require('../services/favorite.service');
const notificationService = require('../services/notification.service');
const conversationService = require('../services/conversation.service');
const showroomService = require('../services/showroom.service');
const ApiError = require('../utils/ApiError');
const { saveImages, deleteUploadedFile } = require('../middleware/upload');
const { clientInfo, getPaging } = require('../utils/http');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

/* ---------- Hồ sơ cá nhân ---------- */
exports.getProfile = async (req, res) => ok(res, await userService.getProfile(req.user.id));
exports.updateProfile = async (req, res) => ok(res, await userService.updateProfile(req.user.id, req.valid.body, clientInfo(req)));
exports.activity = async (req, res) => ok(res, await userService.activity(req.user.id, getPaging(req.query, { defaultSize: 20 })));

exports.uploadAvatar = async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Vui lòng chọn ảnh đại diện');
  const [url] = await saveImages(req.file, 'avatars', { maxWidth: 400 });
  try {
    ok(res, await userService.updateAvatar(req.user.id, url));
  } catch (err) {
    await deleteUploadedFile(url);
    throw err;
  }
};

/** Số liệu nhỏ cho thanh điều hướng: thông báo và tin nhắn chưa đọc */
exports.badges = async (req, res) => {
  const [notifications, messages] = await Promise.all([
    notificationService.unreadCount(req.user.id),
    conversationService.unreadTotal(req.user.id),
  ]);
  ok(res, { notifications, messages });
};

/* ---------- Trang công khai của showroom TUAN ANH 88 (người bán duy nhất) ---------- */
async function showroomPage(id, viewer) {
  const [profile, cars, reviews] = await Promise.all([
    userService.publicProfile(id),
    carService.search({ sellerId: id, sort: 'newest', page: 1, pageSize: 12 }, viewer),
    reviewService.listForSeller(id, { page: 1, pageSize: 10 }),
  ]);
  return { profile, cars: cars.items, reviews };
}

exports.showroom = async (req, res) => ok(res, await showroomPage(await showroomService.showroomId(), req.user));

// Giữ địa chỉ cũ /users/:id/public cho liên kết đã chia sẻ; chỉ trả dữ liệu khi id là tài khoản showroom
exports.publicProfile = async (req, res) => ok(res, await showroomPage(req.valid.params.id, req.user));

exports.sellerReviews = async (req, res) => ok(res, await reviewService.listForSeller(req.valid.params.id, getPaging(req.query, { defaultSize: 10 })));

/* ---------- Danh mục ---------- */
exports.catalog = async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  ok(res, await catalogService.getAll());
};
exports.districts = async (req, res) => ok(res, { items: await catalogService.districtsOf(req.valid.params.id) });
exports.wards = async (req, res) => ok(res, { items: await catalogService.wardsOf(req.valid.params.id) });

/* ---------- Yêu thích ---------- */
exports.favorites = async (req, res) => ok(res, await favoriteService.list(req.user.id, req.valid.query));
exports.favoriteIds = async (req, res) => ok(res, { ids: await favoriteService.ids(req.user.id) });
exports.addFavorite = async (req, res) => ok(res, await favoriteService.add(req.user.id, req.valid.params.carId), 201);
exports.removeFavorite = async (req, res) => ok(res, await favoriteService.remove(req.user.id, req.valid.params.carId));

/* ---------- Thông báo ---------- */
exports.notifications = async (req, res) => {
  const q = req.valid.query;
  ok(res, await notificationService.list(req.user.id, { page: q.page, pageSize: q.pageSize, offset: (q.page - 1) * q.pageSize }, { unreadOnly: q.unread }));
};
exports.readNotification = async (req, res) => {
  await notificationService.markRead(req.user.id, req.valid.params.id);
  ok(res, { read: true });
};
exports.readAllNotifications = async (req, res) => {
  await notificationService.markAllRead(req.user.id);
  ok(res, { read: true });
};
