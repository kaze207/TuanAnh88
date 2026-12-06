'use strict';
/**
 * Trợ lý hỏi đáp dựa trên quy tắc (không gọi dịch vụ AI bên ngoài):
 * hiểu ngân sách, hãng xe, kiểu dáng, nhiên liệu, khu vực Hà Nội trong câu hỏi để gợi ý xe,
 * và trả lời các câu hỏi thường gặp về showroom TUAN ANH 88, đặt lịch, trả góp, an toàn giao dịch.
 */
const { normalizeSearch, removeVietnameseTones } = require('../utils/text');
const catalog = require('./catalog.service');
const carService = require('./car.service');

function parseMoney(numText, unit) {
  const n = Number(String(numText).replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  if (/^ty|^ti/.test(unit)) return Math.round(n * 1e9);
  if (/^tr|^cu/.test(unit)) return Math.round(n * 1e6);
  return null;
}

/** Đọc khoảng giá trong câu: "dưới 500 triệu", "tầm 1 tỷ", "từ 400 đến 600 triệu", "1,2 tỷ" */
function parseBudget(text) {
  const t = removeVietnameseTones(text).toLowerCase().replace(/\s+/g, ' ');
  const unit = '(ty|ti|trieu|tr|cu)';
  let m = new RegExp(`tu\\s*(\\d+(?:[.,]\\d+)?)\\s*${unit}?\\s*(?:den|toi|-)\\s*(\\d+(?:[.,]\\d+)?)\\s*${unit}`).exec(t);
  if (m) {
    const maxUnit = m[4];
    return { min: parseMoney(m[1], m[2] || maxUnit), max: parseMoney(m[3], maxUnit) };
  }
  m = new RegExp(`(duoi|toi da|khong qua|max|it hon)\\s*(\\d+(?:[.,]\\d+)?)\\s*${unit}`).exec(t);
  if (m) return { min: null, max: parseMoney(m[2], m[3]) };
  m = new RegExp(`(tren|tu|toi thieu|hon)\\s*(\\d+(?:[.,]\\d+)?)\\s*${unit}`).exec(t);
  if (m) return { min: parseMoney(m[2], m[3]), max: null };
  m = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${unit}`).exec(t);
  if (m) {
    const v = parseMoney(m[1], m[2]);
    if (v) return { min: Math.round(v * 0.85), max: Math.round(v * 1.15) };
  }
  return null;
}

const BODY_WORDS = [
  [/gam cao|suv/, 'SUV'], [/crossover|cuv/, 'CROSSOVER'], [/sedan|4 cua|bon cua/, 'SEDAN'],
  [/hatchback|xe nho|do thi/, 'HATCHBACK'], [/7 cho|bay cho|8 cho|gia dinh dong|mpv/, 'MPV'], [/ban tai|pickup/, 'PICKUP'],
];
const FUEL_WORDS = [[/xe dien|chay dien|\bev\b/, 'ELECTRIC'], [/hybrid|xang dien/, 'HYBRID'], [/may dau|diesel/, 'DIESEL']];
const OUTSIDE_HANOI_RE = /\b(sai gon|hcm|tphcm|ho chi minh|da nang|hai phong|can tho|hue|nha trang|vung tau|binh duong|dong nai|quang ninh|ha long|bac ninh)\b/;

const FAQ = [
  {
    match: /dang tin|ban xe|dang ban|rao ban|ky gui|moi gioi/,
    reply: 'Website chỉ bán xe do showroom TUAN ANH 88 trực tiếp sở hữu, không nhận đăng tin, không ký gửi, không qua môi giới.',
    links: [{ label: 'Xem xe của showroom', url: '/cars.html' }],
  },
  {
    match: /dia chi|showroom|o dau|lien he|hotline|so dien thoai/,
    reply: 'Showroom TUAN ANH 88 hoạt động tại Hà Nội, bán xe trực tiếp không qua trung gian. Bạn có thể xem hotline, giới thiệu, xe đang bán và đánh giá trên trang showroom.',
    links: [{ label: 'Trang showroom TUAN ANH 88', url: '/seller-profile.html' }],
  },
  {
    match: /dat lich|hen xem|xem xe|lai thu/,
    reply: 'Mở trang chi tiết xe và bấm "Đặt lịch xem xe", chọn ngày giờ trong khung 7 giờ đến 20 giờ tại Hà Nội. Showroom xác nhận xong bạn sẽ nhận được thông báo. Xe đã bán thì không đặt lịch được.',
    links: [{ label: 'Lịch hẹn của tôi', url: '/account/appointments.html' }],
  },
  {
    match: /tra gop|vay|lai suat|khoan vay/,
    reply: 'Bạn có thể dùng công cụ tính trả góp: nhập giá xe, số tiền trả trước, lãi suất và thời hạn vay để xem số tiền trả hằng tháng theo hai cách tính (dư nợ giảm dần và trả đều).',
    links: [{ label: 'Tính trả góp', url: '/loan.html' }],
  },
  {
    match: /lua dao|an toan|coc|dat coc|chuyen khoan truoc/,
    reply: 'Mẹo an toàn: luôn xem xe trực tiếp tại Hà Nội, kiểm tra giấy tờ đăng ký và số khung số máy, không chuyển tiền cọc khi chưa xem xe. Toàn bộ xe đều do showroom TUAN ANH 88 bán trực tiếp, không qua môi giới.',
    links: [{ label: 'Trang showroom', url: '/seller-profile.html' }],
  },
  {
    match: /mat khau|quen mat khau|dang nhap/,
    reply: 'Nếu quên mật khẩu, bấm "Quên mật khẩu" ở trang đăng nhập để nhận liên kết đặt lại. Muốn đổi mật khẩu thì vào Tài khoản > Đổi mật khẩu.',
    links: [{ label: 'Quên mật khẩu', url: '/forgot-password.html' }],
  },
  {
    match: /bao cao|vi pham|to cao/,
    reply: 'Ở trang chi tiết xe hoặc trang showroom có nút "Báo cáo vi phạm". Quản trị viên sẽ xem xét và bạn nhận được thông báo khi có kết quả.',
    links: [{ label: 'Báo cáo của tôi', url: '/account/reports.html' }],
  },
  {
    match: /so sanh/,
    reply: 'Bấm biểu tượng "So sánh" trên thẻ xe để chọn tối đa 3 xe, sau đó mở trang So sánh để xem thông số đặt cạnh nhau.',
    links: [{ label: 'So sánh xe', url: '/compare.html' }],
  },
  {
    match: /dinh gia|gia bao nhieu|gia tham khao|thi truong/,
    reply: 'Trang Phân tích thị trường có giá trung bình theo hãng, theo năm sản xuất và công cụ giá tham khảo theo dòng xe tại Hà Nội.',
    links: [{ label: 'Phân tích thị trường', url: '/market.html' }],
  },
];

function formatPrice(v) {
  if (v >= 1e9) return `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`;
  return `${Math.round(v / 1e6).toLocaleString('vi-VN')} triệu`;
}

async function answer(message, viewer) {
  const t = normalizeSearch(message);
  if (/^(xin chao|chao|hello|hi|alo)\b/.test(t) && t.length < 20) {
    return {
      reply: 'Xin chào! Mình là trợ lý TUAN ANH 88. Bạn có thể hỏi kiểu: "SUV dưới 900 triệu ở Cầu Giấy", "xe điện tầm 500 triệu", hoặc "Showroom ở đâu?".',
      links: [], cars: [],
    };
  }
  if (OUTSIDE_HANOI_RE.test(t)) {
    return {
      reply: 'TUAN ANH 88 hiện chỉ bán và giao xe tại Hà Nội.',
      links: [{ label: 'Xem tất cả xe tại Hà Nội', url: '/cars.html' }],
      cars: [],
    };
  }
  const data = await catalog.getAll();
  const filters = {};
  const notes = [];
  const budget = parseBudget(message);
  if (budget) {
    if (budget.min) filters.priceMin = budget.min;
    if (budget.max) filters.priceMax = budget.max;
    notes.push(budget.min && budget.max ? `giá ${formatPrice(budget.min)} đến ${formatPrice(budget.max)}`
      : budget.max ? `giá dưới ${formatPrice(budget.max)}` : `giá từ ${formatPrice(budget.min)}`);
  }
  const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const brand = data.brands.find((b) => new RegExp(`\\b${escapeRe(normalizeSearch(b.name))}\\b`).test(t));
  if (brand) { filters.brandId = brand.id; notes.push(`hãng ${brand.name}`); }
  for (const [re, code] of BODY_WORDS) {
    if (re.test(t)) {
      const bt = data.bodyTypes.find((b) => b.code === code);
      if (bt) { filters.bodyTypeId = bt.id; notes.push(bt.name); }
      break;
    }
  }
  for (const [re, code] of FUEL_WORDS) {
    if (re.test(t)) {
      const f = data.fuelTypes.find((x) => x.code === code);
      if (f) { filters.fuelTypeId = f.id; notes.push(`nhiên liệu ${f.name.toLowerCase()}`); }
      break;
    }
  }
  const district = (data.districts || []).find((d) => new RegExp(`\\b${escapeRe(normalizeSearch(d.name))}\\b`).test(t));
  if (district) { filters.districtId = district.id; notes.push(`tại ${district.name}, Hà Nội`); }

  const hasFilters = Object.keys(filters).length > 0;
  const faq = FAQ.find((f) => f.match.test(t));
  if (faq && !hasFilters) return { reply: faq.reply, links: faq.links, cars: [] };

  if (hasFilters) {
    const result = await carService.search({ ...filters, sort: 'newest', page: 1, pageSize: 3 }, viewer);
    const query = new URLSearchParams(Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, String(v)]))).toString();
    const total = result.pagination.total;
    return {
      reply: total
        ? `Mình tìm thấy ${total} xe phù hợp (${notes.join(', ')}). Dưới đây là vài gợi ý mới nhất:`
        : `Hiện chưa có xe nào khớp (${notes.join(', ')}). Bạn thử nới khoảng giá hoặc bỏ bớt điều kiện nhé.`,
      links: [{ label: `Xem tất cả ${total} xe`, url: `/cars.html?${query}` }],
      cars: result.items.map((c) => ({
        id: c.id,
        title: c.title,
        price: c.price,
        provinceName: c.provinceName,
        districtName: c.districtName || null,
        thumbnailUrl: c.thumbnailUrl,
      })),
    };
  }
  return {
    reply: 'Mình chưa hiểu rõ câu hỏi. Bạn có thể hỏi về ngân sách và loại xe tại Hà Nội (ví dụ "xe 7 chỗ dưới 700 triệu ở Cầu Giấy"), thông tin showroom, đặt lịch xem xe, trả góp hoặc mẹo giao dịch an toàn.',
    links: [{ label: 'Tìm xe nâng cao', url: '/cars.html' }],
    cars: [],
  };
}

module.exports = { answer, parseBudget };
