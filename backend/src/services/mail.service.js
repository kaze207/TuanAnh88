'use strict';
const nodemailer = require('nodemailer');
const { config } = require('../config/env');

let transporter = null;

function isConfigured() {
  return Boolean(config.mail.host && config.mail.user && config.mail.password);
}

function getTransporter() {
  if (!transporter && isConfigured()) {
    transporter = nodemailer.createTransport({
      host: config.mail.host,
      port: config.mail.port,
      secure: config.mail.secure,
      auth: { user: config.mail.user, pass: config.mail.password },
    });
  }
  return transporter;
}

/** Gửi email; trả về true nếu gửi được, false nếu chưa cấu hình SMTP hoặc gửi lỗi */
async function send({ to, subject, text }) {
  const tx = getTransporter();
  if (!tx) {
    if (!config.isTest) console.info(`[mail] Chưa cấu hình SMTP. Email tới ${to}: ${subject}`);
    return false;
  }
  try {
    await tx.sendMail({ from: config.mail.from, to, subject, text });
    return true;
  } catch (err) {
    console.error('[mail] Gửi email thất bại:', err.message);
    return false;
  }
}

module.exports = { send, isConfigured };
