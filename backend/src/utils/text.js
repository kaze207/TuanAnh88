'use strict';

/**
 * Bỏ dấu tiếng Việt, chuyển chữ thường, gộp khoảng trắng.
 * Dùng cho cột Cars.SearchText và từ khóa tìm kiếm để tìm "xe gia dinh" ra "xe gia đình".
 */
function removeVietnameseTones(input) {
  if (input === null || input === undefined) return '';
  return String(input)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function normalizeSearch(input) {
  return removeVietnameseTones(input)
    .toLowerCase()
    .replace(/[^a-z0-9\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(input) {
  const slug = removeVietnameseTones(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || 'xe';
}

/** Thoát ký tự đặc biệt của LIKE trong SQL Server: %, _, [ */
function escapeLike(input) {
  return String(input).replace(/[[%_]/g, (ch) => `[${ch}]`);
}

/** Ghép chuỗi tìm kiếm cho một tin đăng (tên, hãng, dòng, phiên bản, năm, màu, tỉnh) */
function buildCarSearchText(parts) {
  const text = normalizeSearch(
    [parts.title, parts.brandName, parts.modelName, parts.version, parts.year, parts.color, parts.districtName, parts.provinceName]
      .filter((p) => p !== null && p !== undefined && p !== '')
      .join(' ')
  );
  return text.slice(0, 600);
}

module.exports = { removeVietnameseTones, normalizeSearch, slugify, escapeLike, buildCarSearchText };
