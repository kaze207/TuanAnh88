'use strict';
/**
 * Kiểm thử tích hợp (Supertest) cho phần bảo mật bắt buộc của đề bài:
 * - Người dùng thường bị chặn ở mọi API và trang quản trị (401 hoặc 403).
 * - Admin vào được cả khu quản trị lẫn khu người dùng.
 * - Chống giả mạo yêu cầu (CSRF), kiểm tra dữ liệu đầu vào, tài khoản bị khóa.
 * Các dịch vụ đọc cơ sở dữ liệu được thay bằng bản giả nên chạy được khi chưa cài SQL Server.
 */
const request = require('supertest');

jest.mock('../../src/services/auth.service', () => {
  const actual = jest.requireActual('../../src/services/auth.service');
  return { ...actual, getAuthContext: jest.fn() };
});
jest.mock('../../src/services/user-admin.service', () => ({
  list: jest.fn(),
  detail: jest.fn(),
  setLock: jest.fn(),
  assignRoles: jest.fn(),
  rolesWithPermissions: jest.fn(),
  setRolePermissions: jest.fn(),
}));
jest.mock('../../src/services/dashboard.service', () => ({ overview: jest.fn() }));
jest.mock('../../src/services/favorite.service', () => ({
  list: jest.fn(), ids: jest.fn(), add: jest.fn(), remove: jest.fn(),
}));

const authService = require('../../src/services/auth.service');
const userAdmin = require('../../src/services/user-admin.service');
const dashboardService = require('../../src/services/dashboard.service');
const favoriteService = require('../../src/services/favorite.service');
const { createApp } = require('../../src/app');
const { signToken } = require('../../src/middleware/auth');
const { PERMISSIONS: P, SHOWROOM_ONLY_PERMISSIONS } = require('../../src/config/constants');

const CUSTOMER_PERMS = [P.FAVORITE_USE, P.APPOINTMENT_BOOK, P.MESSAGE_USE, P.REVIEW_WRITE, P.REPORT_WRITE];
const ADMIN_PERMS = Object.values(P).filter((code) => !SHOWROOM_ONLY_PERMISSIONS.includes(code));
const SHOWROOM_PERMS = [...SHOWROOM_ONLY_PERMISSIONS, P.MESSAGE_USE];
const USERS = {
  1: { id: 1, email: 'admin@carmarket.vn', fullName: 'Quản trị viên', status: 'ACTIVE', tokenVersion: 0, roles: ['ADMIN'], perms: ADMIN_PERMS },
  2: { id: 2, email: 'khach@carmarket.vn', fullName: 'Khách hàng', status: 'ACTIVE', tokenVersion: 0, roles: ['CUSTOMER'], perms: CUSTOMER_PERMS },
  3: { id: 3, email: 'bikhoa@carmarket.vn', fullName: 'Tài khoản bị khóa', status: 'LOCKED', tokenVersion: 0, roles: ['CUSTOMER'], perms: CUSTOMER_PERMS },
  4: { id: 4, email: 'nhanvien@carmarket.vn', fullName: 'Nhân viên', status: 'ACTIVE', tokenVersion: 2, roles: ['STAFF'], perms: [P.ADMIN_ACCESS, P.DASHBOARD_VIEW, P.CAR_MODERATE] },
  7: { id: 7, email: 'tuananh88@carmarket.vn', fullName: 'TUAN ANH 88', status: 'ACTIVE', tokenVersion: 0, roles: ['SELLER'], perms: SHOWROOM_PERMS },
};

const app = createApp();

function cookieFor(id, overrides = {}) {
  const u = USERS[id];
  return `cm_token=${signToken({ id: u.id, tokenVersion: overrides.tokenVersion ?? u.tokenVersion })}`;
}

async function csrfPair(agentCookies = []) {
  const res = await request(app).get('/api/auth/csrf').set('Cookie', agentCookies);
  const token = res.body.data.csrfToken;
  return { token, cookie: `cm_csrf=${token}` };
}

beforeEach(() => {
  jest.clearAllMocks();
  authService.getAuthContext.mockImplementation(async (id) => {
    const u = USERS[id];
    if (!u) return null;
    return { ...u, avatarUrl: null, phone: null, permissions: new Set(u.perms) };
  });
  userAdmin.list.mockResolvedValue({ items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } });
  dashboardService.overview.mockResolvedValue({ totals: {} });
  favoriteService.ids.mockResolvedValue([5, 9]);
});

describe('API quản trị chặn người dùng thường', () => {
  const adminGets = ['/api/admin/users', '/api/admin/dashboard', '/api/admin/cars', '/api/admin/roles', '/api/admin/reports'];

  test.each(adminGets)('khách chưa đăng nhập gọi %s nhận 401', async (url) => {
    const res = await request(app).get(url);
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test.each(adminGets)('người dùng thường gọi %s nhận 403', async (url) => {
    const res = await request(app).get(url).set('Cookie', cookieFor(2));
    expect(res.status).toBe(403);
  });

  test('người dùng thường không tự cấp quyền admin được dù gửi đúng mã CSRF', async () => {
    const { token, cookie } = await csrfPair();
    const res = await request(app)
      .put('/api/admin/users/2/roles')
      .set('Cookie', [cookieFor(2), cookie])
      .set('X-CSRF-Token', token)
      .send({ roles: ['ADMIN'] });
    expect(res.status).toBe(403);
    expect(userAdmin.assignRoles).not.toHaveBeenCalled();
  });

  test('admin gọi được API quản trị', async () => {
    const users = await request(app).get('/api/admin/users').set('Cookie', cookieFor(1));
    expect(users.status).toBe(200);
    expect(userAdmin.list).toHaveBeenCalledTimes(1);
    const dash = await request(app).get('/api/admin/dashboard').set('Cookie', cookieFor(1));
    expect(dash.status).toBe(200);
  });

  test('nhân viên chỉ làm được phần được cấp quyền', async () => {
    const dash = await request(app).get('/api/admin/dashboard').set('Cookie', cookieFor(4));
    expect(dash.status).toBe(200);
    const users = await request(app).get('/api/admin/users').set('Cookie', cookieFor(4));
    expect(users.status).toBe(403);
  });

  test('admin dùng được chức năng của khu người dùng', async () => {
    const res = await request(app).get('/api/favorites/ids').set('Cookie', cookieFor(1));
    expect(res.status).toBe(200);
    expect(res.body.data.ids).toEqual([5, 9]);
  });
});

describe('Phiên đăng nhập', () => {
  test('tài khoản bị khóa bị coi như chưa đăng nhập', async () => {
    const res = await request(app).get('/api/favorites/ids').set('Cookie', cookieFor(3));
    expect(res.status).toBe(401);
  });

  test('đổi mật khẩu hoặc đổi quyền làm mã đăng nhập cũ mất hiệu lực', async () => {
    const res = await request(app).get('/api/admin/dashboard').set('Cookie', cookieFor(4, { tokenVersion: 1 }));
    expect(res.status).toBe(401);
  });

  test('mã đăng nhập giả mạo bị từ chối', async () => {
    const jwt = require('jsonwebtoken');
    const fake = jwt.sign({ sub: '1', tv: 0 }, 'khoa-bi-mat-gia-mao-dai-hon-32-ky-tu-123456', { issuer: 'car-market' });
    const res = await request(app).get('/api/admin/users').set('Cookie', `cm_token=${fake}`);
    expect(res.status).toBe(401);
  });

  test('trả về thông tin người đang đăng nhập, không lộ trạng thái nội bộ', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', cookieFor(1));
    expect(res.status).toBe(200);
    expect(res.body.data.user.isAdminArea).toBe(true);
    expect(res.body.data.user.tokenVersion).toBeUndefined();
  });
});

describe('Chống giả mạo yêu cầu (CSRF)', () => {
  test('gửi biểu mẫu không kèm mã CSRF bị chặn', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.vn', password: 'x' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  test('mã trong tiêu đề khác mã trong cookie bị chặn', async () => {
    const { cookie } = await csrfPair();
    const other = await csrfPair();
    const res = await request(app).post('/api/auth/login')
      .set('Cookie', cookie).set('X-CSRF-Token', other.token)
      .send({ email: 'a@b.vn', password: 'x' });
    expect(res.status).toBe(403);
  });

  test('mã tự bịa bị chặn dù tiêu đề và cookie giống nhau', async () => {
    const res = await request(app).post('/api/auth/login')
      .set('Cookie', 'cm_csrf=abc.def').set('X-CSRF-Token', 'abc.def')
      .send({ email: 'a@b.vn', password: 'x' });
    expect(res.status).toBe(403);
  });
});

describe('Kiểm tra dữ liệu đầu vào', () => {
  test('đăng ký sai dữ liệu nhận 400 kèm danh sách lỗi tiếng Việt', async () => {
    const { token, cookie } = await csrfPair();
    const res = await request(app).post('/api/auth/register')
      .set('Cookie', cookie).set('X-CSRF-Token', token)
      .send({ fullName: 'A', email: 'khong-phai-email', password: '123', confirmPassword: '456' });
    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.error.details)).toBe(true);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['fullName', 'email', 'password', 'confirmPassword', 'acceptTerms']));
  });

  test('mã số trên đường dẫn phải là số nguyên dương', async () => {
    const res = await request(app).get('/api/admin/users/abc').set('Cookie', cookieFor(1));
    expect(res.status).toBe(400);
  });

  test('địa chỉ API không tồn tại trả 404 dạng JSON', async () => {
    const res = await request(app).get('/api/khong-co');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('Chặn trang giao diện ngay từ máy chủ', () => {
  test('chưa đăng nhập vào trang quản trị bị chuyển sang trang đăng nhập', async () => {
    const res = await request(app).get('/admin/index.html');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login.html?next=%2Fadmin%2Findex.html');
  });

  test('người dùng thường vào trang quản trị nhận trang 403', async () => {
    const res = await request(app).get('/admin/users.html').set('Cookie', cookieFor(2));
    expect(res.status).toBe(403);
    expect(res.headers['content-type']).toMatch(/html/);
  });

  test('admin vào được trang quản trị và trang tài khoản, nhưng không vào trang bán xe của showroom', async () => {
    for (const url of ['/admin/index.html', '/account/profile.html']) {
      const res = await request(app).get(url).set('Cookie', cookieFor(1));
      expect(res.status).toBe(200);
    }
    const sellerPage = await request(app).get('/seller/cars.html').set('Cookie', cookieFor(1));
    expect(sellerPage.status).toBe(403);
  });

  test('tài khoản showroom vào được trang quản lý xe của showroom', async () => {
    const res = await request(app).get('/seller/cars.html').set('Cookie', cookieFor(7));
    expect(res.status).toBe(200);
  });

  test('khách hàng vào trang showroom nhận 403, không có đường để trở thành người bán', async () => {
    const res = await request(app).get('/seller/cars.html').set('Cookie', cookieFor(2));
    expect(res.status).toBe(403);
    expect(res.headers.location).toBeUndefined();
  });

  test('API trở thành người bán đã bị gỡ bỏ', async () => {
    const { token, cookie } = await csrfPair();
    const res = await request(app).post('/api/users/me/become-seller')
      .set('Cookie', [cookieFor(2), cookie]).set('X-CSRF-Token', token);
    expect(res.status).toBe(404);
  });

  test('khách hàng gọi POST /api/cars nhận 403', async () => {
    const { token, cookie } = await csrfPair();
    const res = await request(app).post('/api/cars')
      .set('Cookie', [cookieFor(2), cookie]).set('X-CSRF-Token', token)
      .send({});
    expect(res.status).toBe(403);
  });

  test('admin gọi POST /api/cars nhận 403 vì không còn quyền bán xe', async () => {
    const { token, cookie } = await csrfPair();
    const res = await request(app).post('/api/cars')
      .set('Cookie', [cookieFor(1), cookie]).set('X-CSRF-Token', token)
      .send({});
    expect(res.status).toBe(403);
  });

  test('trang công khai mở bình thường và có tiêu đề bảo mật', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
  });
});
