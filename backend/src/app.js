'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const { config } = require('./config/env');
const { helmetMiddleware, corsMiddleware } = require('./middleware/security');
const { authenticate } = require('./middleware/auth');
const { csrfProtection } = require('./middleware/csrf');
const { apiLimiter } = require('./middleware/rateLimiters');
const { guardAdmin, guardAccount, guardSeller } = require('./middleware/pageGuard');
const { notFoundApi, errorHandler } = require('./middleware/errorHandler');
const { asyncHandler } = require('./utils/http');
const apiRoutes = require('./routes');
const publicController = require('./controllers/public.controller');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(helmetMiddleware());
  app.use(compression());
  if (!config.isTest) app.use(morgan(config.isProduction ? 'combined' : 'dev'));
  app.use(corsMiddleware());
  app.use(express.json({ limit: '200kb' }));
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  app.use(cookieParser());

  // Ảnh người dùng tải lên (chỉ là ảnh đã kiểm tra, tên ngẫu nhiên)
  fs.mkdirSync(config.uploadDir, { recursive: true });
  app.use('/uploads', express.static(config.uploadDir, {
    maxAge: '7d',
    fallthrough: false,
    setHeaders: (res) => res.set('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox"),
  }));

  // REST API: giới hạn tần suất -> xác thực -> chống CSRF -> định tuyến
  app.use('/api', apiLimiter, authenticate, csrfProtection, apiRoutes);
  app.use('/api', notFoundApi);

  // SEO: sơ đồ trang và đường dẫn thân thiện /xe/ten-xe-123
  app.get('/sitemap.xml', asyncHandler(publicController.sitemap));
  app.get('/xe/:slugId', asyncHandler(publicController.carPage));

  if (config.serveFrontend) {
    // Chặn trang quản trị, trang tài khoản, trang người bán ngay từ máy chủ
    app.use('/admin', authenticate, guardAdmin);
    app.use('/account', authenticate, guardAccount);
    app.use('/seller', authenticate, guardSeller);

    app.use(express.static(config.frontendDir, {
      extensions: ['html'],
      index: 'index.html',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) res.set('Cache-Control', 'no-cache');
        else res.set('Cache-Control', config.isProduction ? 'public, max-age=86400' : 'no-cache');
      },
    }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || !req.accepts('html')) return next();
      return res.status(404).sendFile(path.join(config.frontendDir, '404.html'));
    });
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
