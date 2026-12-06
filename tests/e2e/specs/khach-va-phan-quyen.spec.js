'use strict';
const { test, expect } = require('@playwright/test');
const { login, horizontalOverflow } = require('./helpers');

test.describe('Khách chưa đăng nhập', () => {
  test('xem trang chủ, danh sách, lọc và chi tiết xe', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Xe mới đăng').first()).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await page.goto('/cars.html?brandId=1&sort=price_asc');
    await expect(page.locator('.car-card').first()).toContainText('Toyota');

    await page.goto('/xe/toyota-camry-2-5q-2020-1');
    await expect(page.getByText('Thông số chính')).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
  });

  test('công cụ tính trả góp hiện lịch trả nợ', async ({ page }) => {
    await page.goto('/loan.html');
    await expect(page.getByText('Lịch trả nợ').first()).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
  });

  test('vào trang quản trị bị chuyển sang trang đăng nhập', async ({ page }) => {
    await page.goto('/admin/index.html');
    await expect(page).toHaveURL(/\/login\.html\?next=/);
  });
});

test.describe('Người dùng thường', () => {
  test('dùng được trang tài khoản nhưng bị chặn ở trang quản trị', async ({ page }) => {
    await login(page, 'customer');
    await page.goto('/account/profile.html');
    await expect(page.getByText('Thông tin cá nhân').first()).toBeVisible();

    const res = await page.goto('/admin/index.html');
    expect(res.status()).toBe(403);
    await expect(page.getByText('không có quyền').first()).toBeVisible();

    const api = await page.request.get('/api/admin/users');
    expect(api.status()).toBe(403);
  });
});

test.describe('Quản trị viên', () => {
  test('vào được khu quản trị và cả khu người dùng', async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/admin/index.html');
    await expect(page.getByText('Tài khoản mới theo tháng')).toBeVisible();
    await page.goto('/admin/users.html');
    await expect(page.locator('main')).toContainText('Quản trị viên 1');
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);

    await page.goto('/account/favorites.html');
    await expect(page.getByRole('heading', { name: 'Xe yêu thích', exact: true })).toBeVisible();
  });

  test('duyệt một tin đang chờ', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'may-tinh', 'Chỉ chạy một lần để không duyệt hết dữ liệu mẫu');
    await login(page, 'admin');
    await page.goto('/admin/cars.html?status=PENDING');
    const cards = page.locator('#mod-list .list-card');
    await page.waitForLoadState('networkidle');
    const before = await cards.count();
    test.skip(before === 0, 'Không còn tin chờ duyệt trong dữ liệu');
    await page.locator('#mod-list [data-act=approve]').first().click();
    await expect.poll(() => cards.count()).toBeLessThan(before);
  });
});
