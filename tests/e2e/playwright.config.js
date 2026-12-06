'use strict';
// Cấu hình Playwright. Địa chỉ web lấy từ biến BASE_URL, mặc định http://localhost:3000
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './specs',
  timeout: 30000,
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { outputFolder: 'report', open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'may-tinh', use: { ...devices['Desktop Chrome'] } },
    { name: 'dien-thoai', use: { ...devices['Pixel 7'] } },
  ],
});
