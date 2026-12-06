'use strict';
const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });

const bool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};
const int = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};
const list = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

const config = {
  nodeEnv,
  isProduction,
  isTest,
  port: int(process.env.PORT, 3000),
  appUrl: (process.env.APP_URL || `http://localhost:${int(process.env.PORT, 3000)}`).replace(/\/+$/, ''),
  trustProxy: int(process.env.TRUST_PROXY, 0),
  corsOrigins: list(process.env.CORS_ORIGINS),
  serveFrontend: bool(process.env.SERVE_FRONTEND, true),
  frontendDir: path.resolve(__dirname, '..', '..', '..', 'frontend'),
  uploadDir: path.resolve(__dirname, '..', '..', process.env.UPLOAD_DIR || 'uploads'),

  db: {
    server: process.env.DB_SERVER || 'localhost',
    port: int(process.env.DB_PORT, 1433),
    instanceName: process.env.DB_INSTANCE || undefined,
    database: process.env.DB_NAME || 'CarMarket',
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || '',
    encrypt: bool(process.env.DB_ENCRYPT, true),
    trustServerCertificate: bool(process.env.DB_TRUST_SERVER_CERTIFICATE, true),
    trustedConnection: bool(process.env.DB_TRUSTED_CONNECTION, false),
    poolMax: int(process.env.DB_POOL_MAX, 10),
  },

  auth: {
    jwtSecret: process.env.JWT_SECRET || '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    cookieName: 'cm_token',
    csrfCookieName: 'cm_csrf',
    cookieSecure: bool(process.env.COOKIE_SECURE, isProduction),
    cookieSameSite: (process.env.COOKIE_SAMESITE || 'lax').toLowerCase(),
    bcryptRounds: int(process.env.BCRYPT_ROUNDS, 10),
    resetTokenMinutes: int(process.env.RESET_TOKEN_MINUTES, 30),
  },

  mail: {
    host: process.env.SMTP_HOST || '',
    port: int(process.env.SMTP_PORT, 587),
    secure: bool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.MAIL_FROM || 'TUAN ANH 88 <no-reply@carmarket.vn>',
  },

  upload: {
    maxFileSizeMb: int(process.env.UPLOAD_MAX_FILE_MB, 5),
    maxCarImages: int(process.env.UPLOAD_MAX_CAR_IMAGES, 10),
  },

  backup: {
    enabled: bool(process.env.BACKUP_ENABLED, false),
    cron: process.env.BACKUP_CRON || '0 2 * * *',
    dir: process.env.BACKUP_DIR || 'C:\\CarMarketBackup',
    keepDays: int(process.env.BACKUP_KEEP_DAYS, 14),
  },
};

function assertConfig() {
  const problems = [];
  if (!config.auth.jwtSecret || config.auth.jwtSecret.length < 32) {
    problems.push('JWT_SECRET phải dài tối thiểu 32 ký tự (xem file .env.example)');
  }
  if (!config.db.trustedConnection && (!config.db.user || !config.db.password)) {
    problems.push('Thiếu DB_USER hoặc DB_PASSWORD (hoặc đặt DB_TRUSTED_CONNECTION=true nếu dùng Windows Authentication)');
  }
  if (!['lax', 'strict', 'none'].includes(config.auth.cookieSameSite)) {
    problems.push('COOKIE_SAMESITE chỉ nhận lax, strict hoặc none');
  }
  if (config.auth.cookieSameSite === 'none' && !config.auth.cookieSecure) {
    problems.push('COOKIE_SAMESITE=none bắt buộc COOKIE_SECURE=true (chạy HTTPS)');
  }
  return problems;
}

module.exports = { config, assertConfig };
