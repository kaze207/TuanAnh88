'use strict';
/** Lịch hẹn, tin nhắn, giao dịch, đánh giá, báo cáo vi phạm */
const appointmentService = require('../services/appointment.service');
const conversationService = require('../services/conversation.service');
const transactionService = require('../services/transaction.service');
const reviewService = require('../services/review.service');
const reportService = require('../services/report.service');
const { clientInfo, getPaging } = require('../utils/http');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
const reasonOf = (req) => (req.valid && req.valid.body && req.valid.body.reason) || null;

/* ---------- Lịch hẹn ---------- */
exports.createAppointment = async (req, res) => ok(res, await appointmentService.create(req.user, req.valid.body, clientInfo(req)), 201);
exports.listAppointments = async (req, res) => ok(res, await appointmentService.list(req.user, req.valid.query));
exports.confirmAppointment = async (req, res) => ok(res, await appointmentService.confirm(req.valid.params.id, req.user, clientInfo(req)));
exports.rejectAppointment = async (req, res) => ok(res, await appointmentService.cancel(req.valid.params.id, req.user, reasonOf(req), clientInfo(req), { asSellerReject: true }));
exports.cancelAppointment = async (req, res) => ok(res, await appointmentService.cancel(req.valid.params.id, req.user, reasonOf(req), clientInfo(req)));
exports.completeAppointment = async (req, res) => ok(res, await appointmentService.complete(req.valid.params.id, req.user, clientInfo(req)));

/* ---------- Tin nhắn ---------- */
exports.startConversation = async (req, res) => ok(res, await conversationService.start(req.user, req.valid.body), 201);
exports.listConversations = async (req, res) => ok(res, { items: await conversationService.list(req.user) });
exports.listMessages = async (req, res) => ok(res, await conversationService.messages(req.user, req.valid.params.id, req.valid.query));
exports.sendMessage = async (req, res) => ok(res, await conversationService.send(req.user, req.valid.params.id, req.valid.body.content), 201);
exports.markConversationRead = async (req, res) => {
  await conversationService.markRead(req.user, req.valid.params.id);
  ok(res, { read: true });
};

/* ---------- Giao dịch ---------- */
exports.listTransactions = async (req, res) => ok(res, await transactionService.list(req.user, req.valid.query));
exports.transactionHistory = async (req, res) => ok(res, { items: await transactionService.history(req.valid.params.id, req.user) });
exports.confirmTransaction = async (req, res) => ok(res, await transactionService.confirmByBuyer(req.valid.params.id, req.user, clientInfo(req)));
exports.cancelTransaction = async (req, res) => ok(res, await transactionService.cancel(req.valid.params.id, req.user, reasonOf(req), clientInfo(req)));

/* ---------- Đánh giá ---------- */
exports.createReview = async (req, res) => ok(res, await reviewService.create(req.user, req.valid.body, clientInfo(req)), 201);

/* ---------- Báo cáo vi phạm ---------- */
exports.createReport = async (req, res) => ok(res, await reportService.create(req.user, req.valid.body, clientInfo(req)), 201);
exports.myReports = async (req, res) => ok(res, await reportService.listMine(req.user.id, getPaging(req.query, { defaultSize: 10 })));
