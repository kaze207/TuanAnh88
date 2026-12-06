'use strict';
/**
 * Kết nối Microsoft SQL Server bằng thư viện mssql.
 * Mọi câu lệnh đều dùng tham số (@ten) để chống SQL Injection — không bao giờ nối chuỗi dữ liệu người dùng vào SQL.
 */
const { config } = require('./env');

let sql;
if (config.db.trustedConnection) {
  // Windows Authentication cần driver msnodesqlv8: npm install msnodesqlv8
  sql = require('mssql/msnodesqlv8');
} else {
  sql = require('mssql');
}

function buildPoolConfig(database = config.db.database) {
  if (config.db.trustedConnection) {
    const driver = process.env.DB_DRIVER || 'ODBC Driver 17 for SQL Server';
    const host = config.db.instanceName
      ? `${config.db.server}\\${config.db.instanceName}`
      : `${config.db.server},${config.db.port || 1433}`;
    const encryptStr = config.db.encrypt ? 'yes' : 'no';
    const trustCertStr = config.db.trustServerCertificate ? 'yes' : 'no';

    return {
      connectionString: `Driver={${driver}};Server=${host};Database=${database};Trusted_Connection=Yes;Encrypt=${encryptStr};TrustServerCertificate=${trustCertStr};`,
      pool: { max: config.db.poolMax, min: 0, idleTimeoutMillis: 30000 },
      connectionTimeout: 15000,
      requestTimeout: 30000,
    };
  }

  const base = {
    server: config.db.server,
    database,
    pool: { max: config.db.poolMax, min: 0, idleTimeoutMillis: 30000 },
    connectionTimeout: 15000,
    requestTimeout: 30000,
    options: {
      encrypt: config.db.encrypt,
      trustServerCertificate: config.db.trustServerCertificate,
      useUTC: true,
      enableArithAbort: true,
    },
  };
  if (config.db.instanceName) base.options.instanceName = config.db.instanceName;
  else base.port = config.db.port;

  base.user = config.db.user;
  base.password = config.db.password;
  return base;
}

let poolPromise = null;

function getPool() {
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(buildPoolConfig());
    pool.on('error', (err) => {
      console.error('[database] Lỗi kết nối:', err.message);
    });
    poolPromise = pool.connect().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

/** Gắn tham số vào request với kiểu dữ liệu rõ ràng */
function bindParams(request, params = {}) {
  for (const [name, raw] of Object.entries(params)) {
    if (raw !== null && typeof raw === 'object' && !(raw instanceof Date) && 'type' in raw) {
      request.input(name, raw.type, raw.value === undefined ? null : raw.value);
    } else if (raw === null || raw === undefined) {
      request.input(name, sql.NVarChar(4000), null);
    } else if (raw instanceof Date) {
      request.input(name, sql.DateTime2(3), raw);
    } else if (typeof raw === 'boolean') {
      request.input(name, sql.Bit, raw);
    } else if (typeof raw === 'number') {
      if (Number.isInteger(raw)) {
        request.input(name, Math.abs(raw) > 2147483647 ? sql.BigInt : sql.Int, raw);
      } else {
        request.input(name, sql.Decimal(18, 2), raw);
      }
    } else {
      const text = String(raw);
      request.input(name, text.length > 4000 ? sql.NVarChar(sql.MAX) : sql.NVarChar(4000), text);
    }
  }
  return request;
}

/** Chạy một câu lệnh, trả về { recordset, recordsets, rowsAffected } */
async function query(text, params) {
  const pool = await getPool();
  return bindParams(pool.request(), params).query(text);
}

/** Chạy nhiều câu lệnh trong một giao dịch; lỗi ở bất kỳ bước nào sẽ hoàn tác toàn bộ */
async function withTransaction(work) {
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
  const runner = {
    query: (text, params) => bindParams(new sql.Request(tx), params).query(text),
  };
  try {
    const result = await work(runner);
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // giao dịch có thể đã bị SQL Server tự hủy
    }
    throw err;
  }
}

/** Tạo danh sách tham số cho mệnh đề IN: inList('id', [1,2], params) => "@id0, @id1" */
function inList(prefix, values, params) {
  return values.map((value, i) => {
    params[`${prefix}${i}`] = value;
    return `@${prefix}${i}`;
  }).join(', ');
}

async function closePool() {
  if (poolPromise) {
    const pool = await poolPromise.catch(() => null);
    poolPromise = null;
    if (pool) await pool.close();
  }
}

module.exports = { sql, getPool, query, withTransaction, inList, bindParams, buildPoolConfig, closePool };