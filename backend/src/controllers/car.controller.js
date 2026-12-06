'use strict';
const carService = require('../services/car.service');
const ApiError = require('../utils/ApiError');
const { saveImages, deleteUploadedFile } = require('../middleware/upload');
const { clientInfo, toInt } = require('../utils/http');
const { config } = require('../config/env');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

exports.search = async (req, res) => ok(res, await carService.search(req.valid.query, req.user));

exports.detail = async (req, res) => ok(res, await carService.getDetail(req.valid.params.id, req.user));

exports.similar = async (req, res) => {
  const car = await carService.getBasics(req.valid.params.id);
  const result = await carService.search({
    bodyTypeId: car.bodyTypeId, priceMin: Math.round(car.price * 0.7), priceMax: Math.round(car.price * 1.3),
    excludeId: car.id, sort: 'newest', page: 1, pageSize: 4,
  }, req.user);
  return ok(res, { items: result.items });
};

exports.compare = async (req, res) => {
  const ids = [...new Set(req.valid.query.ids.split(',').map(Number))].slice(0, 3);
  ok(res, { items: await carService.compare(ids) });
};

exports.mapSummary = async (req, res) => ok(res, await carService.mapSummary());

exports.mine = async (req, res) => ok(res, await carService.listMine(req.user.id, req.valid.query));

exports.getForEdit = async (req, res) => ok(res, await carService.getForEdit(req.valid.params.id, req.user));

exports.create = async (req, res) => {
  const files = req.files || [];
  if (files.length > config.upload.maxCarImages) throw ApiError.badRequest(`Tối đa ${config.upload.maxCarImages} ảnh`);
  const urls = await saveImages(files, 'cars');
  try {
    const car = await carService.create(req.user, req.valid.body, urls, clientInfo(req));
    ok(res, car, 201);
  } catch (err) {
    await Promise.all(urls.map(deleteUploadedFile));
    throw err;
  }
};

exports.update = async (req, res) => ok(res, await carService.update(req.valid.params.id, req.user, req.valid.body, clientInfo(req)));
exports.submit = async (req, res) => ok(res, await carService.submit(req.valid.params.id, req.user, clientInfo(req)));
exports.hide = async (req, res) => ok(res, await carService.hide(req.valid.params.id, req.user, clientInfo(req)));
exports.unhide = async (req, res) => ok(res, await carService.unhide(req.valid.params.id, req.user, clientInfo(req)));
exports.markSold = async (req, res) => ok(res, await carService.markSold(req.valid.params.id, req.user, req.valid.body, clientInfo(req)));
exports.interestedBuyers = async (req, res) => ok(res, { items: await carService.interestedBuyers(req.valid.params.id, req.user) });

exports.remove = async (req, res) => {
  await carService.remove(req.valid.params.id, req.user, clientInfo(req));
  ok(res, { deleted: true });
};

exports.addImages = async (req, res) => {
  const files = req.files || [];
  if (!files.length) throw ApiError.badRequest('Vui lòng chọn ít nhất 1 ảnh');
  const urls = await saveImages(files, 'cars');
  try {
    ok(res, await carService.addImages(req.valid.params.id, req.user, urls), 201);
  } catch (err) {
    await Promise.all(urls.map(deleteUploadedFile));
    throw err;
  }
};

exports.deleteImage = async (req, res) => {
  const imageId = toInt(req.params.imageId);
  if (!imageId) throw ApiError.badRequest('Mã ảnh không hợp lệ');
  ok(res, await carService.deleteImage(req.valid.params.id, imageId, req.user));
};

exports.setPrimaryImage = async (req, res) => {
  const imageId = toInt(req.params.imageId);
  if (!imageId) throw ApiError.badRequest('Mã ảnh không hợp lệ');
  ok(res, { images: await carService.setPrimaryImage(req.valid.params.id, imageId, req.user) });
};

exports.reorderImages = async (req, res) => ok(res, { images: await carService.reorderImages(req.valid.params.id, req.valid.body.imageIds, req.user) });
