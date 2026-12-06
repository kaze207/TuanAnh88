'use strict';
// Tài khoản lấy từ dữ liệu mẫu (database/04_seed_admins.sql và 05_seed_sample.sql)
const ACCOUNTS = {
  admin: { email: process.env.E2E_ADMIN_EMAIL || 'admin1@carmarket.vn', password: process.env.E2E_ADMIN_PASSWORD || 'CarMarket@2026' },
  customer: { email: process.env.E2E_CUSTOMER_EMAIL || 'dung.pham@example.com', password: process.env.E2E_CUSTOMER_PASSWORD || 'User@12345' },
};

async function login(page, who) {
  const { email, password } = ACCOUNTS[who];
  await page.goto('/login.html');
  await page.fill('#email', email);
  await page.fill('#password', password);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith('/login')),
    page.click('#login-form button[type=submit]'),
  ]);
}

/** Trang không được rộng hơn màn hình (không bị cuộn ngang trên điện thoại) */
async function horizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

module.exports = { ACCOUNTS, login, horizontalOverflow };
