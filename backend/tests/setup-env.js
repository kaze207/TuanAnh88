'use strict';
// Biến môi trường dùng riêng cho kiểm thử tự động (không cần SQL Server thật)
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-that-is-long-enough-1234567890';
process.env.DB_USER = 'test';
process.env.DB_PASSWORD = 'test';
process.env.SERVE_FRONTEND = 'true';
