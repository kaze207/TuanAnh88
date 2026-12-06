// Trang chi tiết xe: ảnh, thông số, người bán, đặt lịch, nhắn tin, yêu thích, so sánh, báo cáo, ước tính trả góp
import { initPage } from '../components/page.js';
import { carCardHtml, bindCarCardActions } from '../components/car-card.js';
import { getCompareIds, toggleCompare } from '../components/compare-store.js';
import { calculateLoan } from '../components/loan-calc.js';
import { get, post, del } from '../core/api.js';
import { loginUrl } from '../core/auth.js';
import {
  escapeHtml, safeUrl, qs, formatPrice, formatMoney, formatKm, formatDate, formatDateTime, avatarHtml, timeAgo,
  CAR_STATUS, ORIGIN_LABELS, REPORT_REASONS, carUrl,
} from '../core/utils.js';
import { icon } from '../core/icons.js';
import { toast, toastError, openModal, setBusy, errorState, starsHtml } from '../core/ui.js';

let car = null;
let user = null;

function carIdFromUrl() {
  const q = new URLSearchParams(window.location.search).get('id');
  if (q) return Number(q);
  const m = /-(\d+)$/.exec(window.location.pathname);
  if (m) return Number(m[1]);
  const meta = document.querySelector('meta[name="car-id"]');
  return meta ? Number(meta.content) : null;
}

function requireUser() {
  if (user) return true;
  window.location.href = loginUrl();
  return false;
}

function galleryHtml(images) {
  const list = images.length ? images : [{ url: '/assets/img/car-placeholder.svg' }];
  return `
    <div class="gallery">
      <div class="main-img">
        <img id="main-img" src="${escapeHtml(safeUrl(list[0].url))}" alt="${escapeHtml(car.title)}">
        ${list.length > 1 ? `<button type="button" class="nav-btn prev" aria-label="Ảnh trước">${icon('chevronLeft')}</button>
        <button type="button" class="nav-btn next" aria-label="Ảnh sau">${icon('chevronRight')}</button>` : ''}
        <span class="badge dark counter" id="img-counter">1/${list.length}</span>
      </div>
      ${list.length > 1 ? `<div class="thumbs">${list.map((img, i) => `<button type="button" data-i="${i}" aria-label="Ảnh ${i + 1}" ${i === 0 ? 'aria-current="true"' : ''}><img src="${escapeHtml(safeUrl(img.url))}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
    </div>`;
}

function bindGallery(images) {
  if (images.length < 2) return;
  let index = 0;
  const show = (i) => {
    index = (i + images.length) % images.length;
    qs('#main-img').src = safeUrl(images[index].url);
    qs('#img-counter').textContent = `${index + 1}/${images.length}`;
    document.querySelectorAll('.thumbs button').forEach((b, k) => b.setAttribute('aria-current', String(k === index)));
  };
  qs('.nav-btn.prev').onclick = () => show(index - 1);
  qs('.nav-btn.next').onclick = () => show(index + 1);
  document.querySelectorAll('.thumbs button').forEach((b) => { b.onclick = () => show(Number(b.dataset.i)); });
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('.modal-backdrop') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  });
}

function specsHtml() {
  const specs = [
    ['calendar', 'Năm sản xuất', car.year],
    ['gauge', 'Số km đã đi', formatKm(car.mileage)],
    ['fuel', 'Nhiên liệu', car.fuelTypeName],
    ['transmission', 'Hộp số', car.transmissionName],
    ['car', 'Kiểu dáng', car.bodyTypeName],
    ['users', 'Số chỗ ngồi', car.seats ? `${car.seats} chỗ` : 'Chưa cập nhật'],
    ['gear', 'Động cơ', car.engineCapacity ? `${car.engineCapacity} lít` : car.fuelTypeCode === 'ELECTRIC' ? 'Động cơ điện' : 'Chưa cập nhật'],
    ['tag', 'Xuất xứ', ORIGIN_LABELS[car.origin]],
    ['image', 'Màu ngoại thất', car.exteriorColor || 'Chưa cập nhật'],
    ['image', 'Màu nội thất', car.interiorColor || 'Chưa cập nhật'],
    ['user', 'Số đời chủ', car.ownerCount ? `${car.ownerCount} chủ` : 'Chưa cập nhật'],
    ['grid', 'Số cửa', car.doors ? `${car.doors} cửa` : 'Chưa cập nhật'],
  ];
  return specs.map(([ic, k, v]) => `<div class="spec">${icon(ic)}<div><div class="k">${k}</div><div class="v">${escapeHtml(v)}</div></div></div>`).join('');
}

function featuresHtml() {
  if (!car.features.length) return '<p class="muted">Showroom chưa liệt kê tiện nghi.</p>';
  const groups = car.features.reduce((acc, f) => { (acc[f.groupName] = acc[f.groupName] || []).push(f.name); return acc; }, {});
  return `<div class="feature-groups">${Object.entries(groups).map(([g, items]) => `<div><h4>${escapeHtml(g)}</h4><ul>${items.map((n) => `<li>${icon('check')}${escapeHtml(n)}</li>`).join('')}</ul></div>`).join('')}</div>`;
}

function ownerNotice() {
  if (!car.viewer.isOwner && !car.viewer.canModerate) return '';
  const st = CAR_STATUS[car.status];
  let html = `<div class="alert ${car.status === 'REJECTED' ? 'danger' : 'info'} mb-4"><strong>${car.viewer.isOwner ? 'Đây là tin đăng của bạn.' : 'Bạn đang xem với quyền kiểm duyệt.'}</strong> Trạng thái: ${escapeHtml(st ? st.label : car.status)}.`;
  if (car.rejectReason) html += ` Lý do từ chối: ${escapeHtml(car.rejectReason)}`;
  if (car.viewer.canEdit && car.viewer.isOwner) html += ` <a href="/seller/car-form.html?id=${car.id}">Sửa tin</a> · <a href="/seller/cars.html">Quản lý tin</a>`;
  if (car.viewer.canModerate && car.status === 'PENDING') html += ` <a href="/admin/cars.html?status=PENDING">Mở trang duyệt tin</a>`;
  return `${html}</div>`;
}

function render() {
  document.title = `${car.title} | TUAN ANH 88`;
  const sold = car.status === 'SOLD';
  const inCompare = getCompareIds().includes(car.id);
  const appt = car.viewer.activeAppointment;
  qs('#main').innerHTML = `
    <div class="container">
      <nav class="breadcrumb mt-4" aria-label="Đường dẫn"><a href="/">Trang chủ</a><a href="/cars.html">Mua xe</a><a href="/cars.html?brandId=${car.brandId}">${escapeHtml(car.brandName)}</a><span>${escapeHtml(car.modelName)}</span></nav>
      <div class="detail">
        <div class="stack">
          ${ownerNotice()}
          ${galleryHtml(car.images)}
          <div class="card"><div class="card-body">
            <div class="detail-title"><h1>${escapeHtml(car.title)}</h1>
              <div class="row small muted">${icon('pin')} ${escapeHtml([car.wardName, car.districtName, car.provinceName].filter(Boolean).join(', '))}
                <span>·</span>${icon('eye')} ${car.viewCount} lượt xem <span>·</span>${icon('heart')} ${car.favoriteCount} lượt lưu <span>·</span> Đăng ${escapeHtml(timeAgo(car.approvedAt || car.createdAt))}</div></div>
          </div></div>
          <div class="card"><div class="card-header"><h2>Thông số chính</h2></div><div class="card-body"><div class="spec-grid">${specsHtml()}</div></div></div>
          <div class="card"><div class="card-header"><h2>Tiện nghi và an toàn</h2></div><div class="card-body">${featuresHtml()}</div></div>
          <div class="card"><div class="card-header"><h2>Mô tả của showroom</h2></div><div class="card-body"><div class="description">${escapeHtml(car.description || 'Showroom chưa viết mô tả.')}</div>
            ${car.addressLine ? `<p class="mt-4 mb-0"><strong>Địa chỉ xem xe:</strong> ${escapeHtml(car.addressLine)}</p>` : ''}</div></div>
          <div class="card"><div class="card-header"><h2>Ước tính trả góp</h2><a class="btn ghost sm" href="/loan.html?price=${car.price}">Tính chi tiết</a></div>
            <div class="card-body" id="loan-mini"></div></div>
        </div>
        <aside class="side-card">
          <div class="card"><div class="card-body stack">
            <div><div class="detail-price">${escapeHtml(formatPrice(car.price))}</div>
              <div class="small muted">${escapeHtml(formatMoney(car.price))}${car.isNegotiable ? ' · Có thương lượng' : ''}</div></div>
            ${sold ? '<div class="alert info">Xe này đã được bán. Bạn có thể xem các xe tương tự bên dưới.</div>' : ''}
            ${appt ? `<div class="alert success">Bạn đã đặt lịch xem xe lúc <strong>${escapeHtml(formatDateTime(appt.scheduledAt))}</strong> (${appt.status === 'CONFIRMED' ? 'đã xác nhận' : 'chờ showroom xác nhận'}). <a href="/account/appointments.html">Xem lịch hẹn</a></div>` : ''}
            <div class="actions-col">
              ${!car.viewer.isOwner && !sold && !appt ? `<button type="button" class="btn lg" id="btn-book">${icon('calendar')}Đặt lịch xem xe</button>` : ''}
              ${!car.viewer.isOwner ? `<button type="button" class="btn secondary" id="btn-message">${icon('message')}${car.viewer.conversationId ? 'Mở cuộc trò chuyện' : 'Nhắn tin cho showroom'}</button>` : ''}
              <div class="row">
                <button type="button" class="btn secondary grow" id="btn-fav" aria-pressed="${car.isFavorite}">${icon('heart')}<span>${car.isFavorite ? 'Đã lưu' : 'Lưu xe'}</span></button>
                <button type="button" class="btn secondary grow" id="btn-compare" aria-pressed="${inCompare}">${icon('scale')}<span>${inCompare ? 'Đang so sánh' : 'So sánh'}</span></button>
              </div>
              <button type="button" class="btn ghost sm" id="btn-share">${icon('send')}Sao chép liên kết chia sẻ</button>
            </div>
          </div></div>
          <div class="card"><div class="card-body stack">
            <div class="seller-box">${avatarHtml(car.seller.fullName, car.seller.avatarUrl, 'lg')}<div>
              <div class="name">Showroom ${escapeHtml(car.seller.fullName)}</div>
              <div class="small muted">${car.seller.reviewCount ? `${starsHtml(car.seller.avgRating)} ${car.seller.avgRating} (${car.seller.reviewCount} đánh giá)` : 'Chưa có đánh giá'}</div>
              <div class="small muted">Hoạt động từ ${escapeHtml(formatDate(car.seller.memberSince))} · ${car.seller.approvedCount} xe đang bán</div></div></div>
            <div class="small muted">Mua trực tiếp từ showroom, không qua trung gian. Chỉ bán tại Hà Nội.</div>
            <a class="btn secondary" href="tel:${escapeHtml(car.seller.phone)}" id="btn-phone">${icon('phone')}${escapeHtml(car.seller.phone || 'Chưa có số hotline')}</a>
            <a class="btn ghost sm" href="/seller-profile.html">Xem trang showroom</a>
          </div></div>
          <div class="card"><div class="card-body">
            <h3 class="small bold">${icon('shield')} Mua xe an toàn</h3>
            <ul class="small muted mb-0"><li>Xem xe và giấy tờ trực tiếp trước khi đặt cọc.</li><li>Kiểm tra số khung, số máy khớp đăng ký xe.</li><li>Không chuyển tiền trước cho người lạ.</li></ul>
            ${!car.viewer.isOwner ? `<button type="button" class="btn ghost sm mt-2" id="btn-report">${icon('flag')}Báo cáo xe vi phạm</button>` : ''}
          </div></div>
        </aside>
      </div>
      <section class="section"><div class="section-title"><h2>Xe tương tự</h2><a href="/cars.html?bodyTypeId=${car.bodyTypeId}">Xem thêm</a></div><div class="car-grid" id="similar"></div></section>
    </div>`;
  bindGallery(car.images);
  bindActions();
  renderLoanMini();
  addStructuredData();
  loadSimilar();
}

function renderLoanMini() {
  const box = qs('#loan-mini');
  const down = Math.round(car.price * 0.3);
  const r = calculateLoan({ price: car.price, downPayment: down, annualRate: 9, months: 60, method: 'declining' });
  box.innerHTML = `<div class="loan-mini"><div class="small muted">Trả trước 30% (${escapeHtml(formatPrice(down))}), vay 5 năm, lãi suất tham khảo 9% một năm, dư nợ giảm dần</div>
    <div class="big">${escapeHtml(formatMoney(r.firstPayment))} <span class="small muted">tháng đầu</span></div>
    <div class="small muted">Giảm dần còn ${escapeHtml(formatMoney(r.lastPayment))} ở tháng cuối. Tổng lãi khoảng ${escapeHtml(formatPrice(r.totalInterest))}.</div></div>
    <p class="small subtle mt-2 mb-0">Số liệu chỉ để tham khảo, lãi suất thực tế do ngân hàng quyết định.</p>`;
}

function addStructuredData() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: car.title,
    brand: { '@type': 'Brand', name: car.brandName },
    model: car.modelName,
    vehicleModelDate: String(car.year),
    mileageFromOdometer: { '@type': 'QuantitativeValue', value: car.mileage, unitCode: 'KMT' },
    fuelType: car.fuelTypeName,
    vehicleTransmission: car.transmissionName,
    image: car.images.map((i) => new URL(i.url, window.location.origin).href),
    offers: { '@type': 'Offer', price: car.price, priceCurrency: 'VND', availability: car.status === 'SOLD' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock' },
  };
  const s = document.createElement('script');
  s.type = 'application/ld+json';
  s.textContent = JSON.stringify(data);
  document.head.appendChild(s);
}

async function loadSimilar() {
  const box = qs('#similar');
  try {
    const data = await get(`/cars/${car.id}/similar`);
    box.innerHTML = data.items.length ? data.items.map((c) => carCardHtml(c)).join('') : '<p class="muted">Chưa có xe tương tự.</p>';
    bindCarCardActions(box);
  } catch (err) {
    box.innerHTML = '';
  }
}

function toLocalInput(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function openBooking() {
  if (!requireUser()) return;
  const min = new Date(Date.now() + 2 * 3600 * 1000);
  min.setMinutes(0, 0, 0);
  const max = new Date(Date.now() + 60 * 86400 * 1000);
  const suggested = new Date(Date.now() + 86400 * 1000);
  suggested.setHours(9, 0, 0, 0);
  const modal = openModal({
    title: 'Đặt lịch xem xe',
    bodyHtml: `<form id="book-form" class="stack" novalidate>
      <p class="mb-0"><strong>${escapeHtml(car.title)}</strong></p>
      <div class="field"><label for="b-time" class="required">Thời gian muốn xem xe</label>
        <input id="b-time" name="scheduledAt" type="datetime-local" class="input" required min="${toLocalInput(min)}" max="${toLocalInput(max)}" value="${toLocalInput(suggested)}">
        <div class="hint">Trong khung 7 giờ đến 20 giờ, mỗi buổi khoảng 60 phút. Showroom sẽ xác nhận hoặc đề nghị giờ khác.</div></div>
      <div class="field"><label for="b-note">Lời nhắn cho showroom</label>
        <textarea id="b-note" name="note" class="textarea" maxlength="500" placeholder="Ví dụ: tôi muốn lái thử và kiểm tra giấy tờ."></textarea></div>
      <div class="error-text hidden" id="b-error"></div></form>`,
    footerHtml: '<button class="btn secondary" data-close type="button">Hủy</button><button class="btn" id="b-submit" type="button">Gửi lịch hẹn</button>',
  });
  modal.root.querySelector('#b-submit').addEventListener('click', async (e) => {
    const form = modal.root.querySelector('#book-form');
    const err = modal.root.querySelector('#b-error');
    const value = form.scheduledAt.value;
    const when = value ? new Date(value) : null;
    let message = '';
    if (!when || Number.isNaN(when.getTime())) message = 'Vui lòng chọn thời gian';
    else if (when < new Date(Date.now() + 3600 * 1000)) message = 'Vui lòng đặt lịch trước ít nhất 1 giờ';
    else if (when.getHours() < 7 || when.getHours() + when.getMinutes() / 60 > 19) message = 'Chỉ nhận lịch trong khung 7 giờ đến 20 giờ (bắt đầu muộn nhất 19 giờ)';
    if (message) { err.textContent = message; err.classList.remove('hidden'); return; }
    setBusy(e.currentTarget, true, 'Đang gửi...');
    try {
      await post('/appointments', { carId: car.id, scheduledAt: when.toISOString(), note: form.note.value.trim() });
      modal.close();
      toast('Đã gửi lịch hẹn. Bạn sẽ nhận thông báo khi showroom xác nhận.', 'success');
      car = await get(`/cars/${car.id}`);
      render();
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
      setBusy(e.currentTarget, false);
    }
  });
}

function openMessage() {
  if (!requireUser()) return;
  if (car.viewer.conversationId) {
    window.location.href = `/account/messages.html?c=${car.viewer.conversationId}`;
    return;
  }
  const modal = openModal({
    title: `Nhắn tin cho ${car.seller.fullName}`,
    bodyHtml: `<div class="field"><label for="m-text" class="required">Nội dung</label>
      <textarea id="m-text" class="textarea" maxlength="2000">Chào anh/chị, xe ${escapeHtml(car.title)} còn bán không ạ?</textarea></div>`,
    footerHtml: '<button class="btn secondary" data-close type="button">Hủy</button><button class="btn" id="m-send" type="button">Gửi tin nhắn</button>',
  });
  modal.root.querySelector('#m-send').addEventListener('click', async (e) => {
    const content = modal.root.querySelector('#m-text').value.trim();
    if (!content) return;
    setBusy(e.currentTarget, true, 'Đang gửi...');
    try {
      const conv = await post('/conversations', { carId: car.id, content });
      window.location.href = `/account/messages.html?c=${conv.id}`;
    } catch (ex) {
      toastError(ex);
      setBusy(e.currentTarget, false);
    }
  });
}

function openReport() {
  if (!requireUser()) return;
  const modal = openModal({
    title: 'Báo cáo xe vi phạm',
    bodyHtml: `<div class="stack"><div class="field"><label for="r-reason" class="required">Lý do</label>
      <select id="r-reason" class="select">${Object.entries(REPORT_REASONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="field"><label for="r-desc">Mô tả thêm</label><textarea id="r-desc" class="textarea" maxlength="1000" placeholder="Bạn thấy điều gì chưa đúng?"></textarea></div></div>`,
    footerHtml: '<button class="btn secondary" data-close type="button">Hủy</button><button class="btn danger" id="r-send" type="button">Gửi báo cáo</button>',
  });
  modal.root.querySelector('#r-send').addEventListener('click', async (e) => {
    setBusy(e.currentTarget, true, 'Đang gửi...');
    try {
      await post('/reports', { targetType: 'CAR', carId: car.id, reason: modal.root.querySelector('#r-reason').value, description: modal.root.querySelector('#r-desc').value.trim() });
      modal.close();
      toast('Cảm ơn bạn. Quản trị viên sẽ xem xét báo cáo sớm.', 'success');
    } catch (ex) {
      toastError(ex);
      setBusy(e.currentTarget, false);
    }
  });
}

function bindActions() {
  const book = qs('#btn-book');
  if (book) book.onclick = openBooking;
  const msg = qs('#btn-message');
  if (msg) msg.onclick = openMessage;
  const report = qs('#btn-report');
  if (report) report.onclick = openReport;
  qs('#btn-fav').onclick = async (e) => {
    if (!requireUser()) return;
    const btn = e.currentTarget;
    const on = btn.getAttribute('aria-pressed') === 'true';
    try {
      if (on) await del(`/favorites/${car.id}`);
      else await post(`/favorites/${car.id}`);
      btn.setAttribute('aria-pressed', String(!on));
      btn.querySelector('span').textContent = on ? 'Lưu xe' : 'Đã lưu';
      toast(on ? 'Đã bỏ khỏi xe yêu thích' : 'Đã lưu vào xe yêu thích', 'success', 2000);
    } catch (ex) {
      toastError(ex);
    }
  };
  qs('#btn-compare').onclick = (e) => {
    const state = toggleCompare(car.id);
    if (state === null) return;
    e.currentTarget.setAttribute('aria-pressed', String(state));
    e.currentTarget.querySelector('span').textContent = state ? 'Đang so sánh' : 'So sánh';
  };
  qs('#btn-share').onclick = async () => {
    const url = new URL(carUrl(car), window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      toast('Đã sao chép liên kết', 'success', 2000);
    } catch (err) {
      toast(url, 'info', 8000);
    }
  };
}

(async () => {
  user = await initPage({ active: 'cars' });
  const id = carIdFromUrl();
  if (!id) {
    qs('#main').innerHTML = `<div class="container">${errorState({ message: 'Đường dẫn xe không hợp lệ.' })}</div>`;
    return;
  }
  try {
    car = await get(`/cars/${id}`);
    render();
  } catch (err) {
    qs('#main').innerHTML = `<div class="container">${errorState(err)}<p class="text-center"><a class="btn" href="/cars.html">Xem các xe khác</a></p></div>`;
  }
})();
