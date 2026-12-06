'use strict';
/**
 * Kiểm soát tải ảnh lên:
 * - Chỉ nhận JPEG, PNG, WebP; giới hạn dung lượng và số lượng.
 * - Kiểm tra "chữ ký" đầu tệp (magic bytes), không tin phần mở rộng hay kiểu tệp trình duyệt gửi.
 * - Đặt tên tệp ngẫu nhiên, không dùng tên gốc; nếu có thư viện sharp thì nén lại thành WebP
 *   (loại bỏ siêu dữ liệu và mọi nội dung lạ nhúng trong ảnh).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { config } = require('../config/env');
const ApiError = require('../utils/ApiError');

let sharp = null;
try {
  sharp = require('sharp');
} catch (err) {
  sharp = null;
}

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

function imageUpload(fieldName, maxCount) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: config.upload.maxFileSizeMb * 1024 * 1024,
      files: maxCount,
      fields: 60,
      fieldSize: 64 * 1024,
    },
    fileFilter: (req, file, cb) => {
      if (!ALLOWED_MIME.has(file.mimetype)) {
        return cb(ApiError.badRequest('Chỉ chấp nhận ảnh JPG, PNG hoặc WebP'));
      }
      return cb(null, true);
    },
  });
  return maxCount === 1 ? upload.single(fieldName) : upload.array(fieldName, maxCount);
}

/** Kiểm tra và ghi ảnh xuống thư mục uploads/<subdir>, trả về danh sách đường dẫn công khai */
async function saveImages(files, subdir, { maxWidth = 1600 } = {}) {
  const list = Array.isArray(files) ? files : files ? [files] : [];
  const dir = path.join(config.uploadDir, subdir);
  await fs.promises.mkdir(dir, { recursive: true });
  const prepared = [];
  for (const file of list) {
    const type = detectImageType(file.buffer);
    if (!type) throw ApiError.badRequest(`Tệp "${String(file.originalname).slice(0, 60)}" không phải ảnh hợp lệ`);
    const name = crypto.randomBytes(16).toString('hex');
    if (sharp) {
      try {
        const output = await sharp(file.buffer, { failOn: 'error' })
          .rotate()
          .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        prepared.push({ name: `${name}.webp`, buffer: output });
      } catch (err) {
        throw ApiError.badRequest(`Ảnh "${String(file.originalname).slice(0, 60)}" bị hỏng hoặc không đọc được`);
      }
    } else {
      prepared.push({ name: `${name}.${type}`, buffer: file.buffer });
    }
  }
  const urls = [];
  for (const item of prepared) {
    await fs.promises.writeFile(path.join(dir, item.name), item.buffer, { flag: 'wx' });
    urls.push(`/uploads/${subdir}/${item.name}`);
  }
  return urls;
}

/** Xóa tệp đã tải lên (bỏ qua ảnh mẫu và đường dẫn lạ) */
async function deleteUploadedFile(url) {
  if (typeof url !== 'string' || !/^\/uploads\/[a-z]+\/[a-f0-9]{32}\.(webp|jpg|png)$/.test(url)) return;
  const filePath = path.join(config.uploadDir, url.replace(/^\/uploads\//, ''));
  if (!filePath.startsWith(config.uploadDir)) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    // tệp có thể đã bị xóa trước đó
  }
}

module.exports = { imageUpload, saveImages, deleteUploadedFile, detectImageType, hasSharp: () => Boolean(sharp) };
