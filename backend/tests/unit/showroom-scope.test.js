'use strict';
/**
 * Kiểm thử đơn vị cho mô hình một người bán (Showroom TUAN ANH 88) và phạm vi Hà Nội:
 * - Gán/gỡ vai trò SELLER bị chặn ở user-admin.service.
 * - Cấp quyền bán xe (car.create) cho vai trò khác SELLER bị chặn.
 * - resolveServiceProvince chặn tỉnh khác Hà Nội và mặc định trả về Hà Nội khi bỏ trống.
 * - buildSearchWhere luôn gắn phạm vi showroom và Hà Nội (scope_p.Slug = 'ha-noi').
 */
jest.mock('../../src/config/database', () => ({
  query: jest.fn(),
  withTransaction: jest.fn(),
  inList: jest.fn((prefix, values, params) => values.map((val, i) => {
    const key = `${prefix}${i}`;
    params[key] = val;
    return `@${key}`;
  }).join(', ')),
}));
jest.mock('../../src/services/audit.service', () => ({ log: jest.fn() }));

const db = require('../../src/config/database');
const showroom = require('../../src/services/showroom.service');
const userAdmin = require('../../src/services/user-admin.service');
const carService = require('../../src/services/car.service');

beforeEach(() => {
  jest.clearAllMocks();
  showroom.invalidate();
});

describe('Quy tắc chỉ showroom TUAN ANH 88 được bán xe', () => {
  const admin = { id: 1, roles: ['ADMIN'] };
  const client = { ip: '127.0.0.1', userAgent: 'jest' };

  test('assignRoles chặn gán vai trò SELLER cho tài khoản khác showroom', async () => {
    const tx = {
      query: jest.fn().mockResolvedValueOnce({ recordset: [{ ok: 1, isShowroom: 0 }] }),
    };
    db.withTransaction.mockImplementation(async (fn) => fn(tx));

    await expect(userAdmin.assignRoles(10, admin, ['CUSTOMER', 'SELLER'], client))
      .rejects.toMatchObject({ status: 400 });
  });

  test('assignRoles chặn gỡ vai trò SELLER khỏi tài khoản showroom', async () => {
    const tx = {
      query: jest.fn().mockResolvedValueOnce({ recordset: [{ ok: 1, isShowroom: 1 }] }),
    };
    db.withTransaction.mockImplementation(async (fn) => fn(tx));

    await expect(userAdmin.assignRoles(7, admin, ['CUSTOMER'], client))
      .rejects.toMatchObject({ status: 400 });
  });

  test('setRolePermissions chặn cấp quyền car.create cho vai trò CUSTOMER', async () => {
    db.query
      .mockResolvedValueOnce({ recordset: [{ code: 'CUSTOMER' }] })
      .mockResolvedValueOnce({ recordset: [{ id: 6, code: 'car.create' }] });

    await expect(userAdmin.setRolePermissions(4, admin, [6], client))
      .rejects.toMatchObject({ status: 400 });
  });
});

describe('Phạm vi bán chỉ tại Hà Nội', () => {
  test('resolveServiceProvince từ chối tỉnh khác Hà Nội (400) và trả mã Hà Nội khi bỏ trống', async () => {
    db.query.mockResolvedValue({
      recordsets: [[{ id: 7 }], [{ id: 1 }]],
    });

    await expect(showroom.resolveServiceProvince(2)).rejects.toMatchObject({ status: 400 });
    await expect(showroom.resolveServiceProvince(null)).resolves.toBe(1);
    await expect(showroom.resolveServiceProvince(undefined)).resolves.toBe(1);
    await expect(showroom.resolveServiceProvince(1)).resolves.toBe(1);
  });

  test('buildSearchWhere luôn chứa điều kiện phạm vi Hà Nội và showroom', () => {
    const params = {};
    const where = carService.buildSearchWhere({ q: 'camry', districtId: 5 }, params);
    const joined = where.join(' AND ');
    expect(joined).toContain("scope_p.Slug = 'ha-noi'");
    expect(joined).toContain("scope_r.Code = 'SELLER'");
    expect(params.districtId).toBe(5);
  });
});
