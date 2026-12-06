import { initPage } from '../components/page.js';
import { carCardHtml, bindCarCardActions } from '../components/car-card.js';
import { get, post } from '../core/api.js';
import { loginUrl } from '../core/auth.js';
import { escapeHtml, qs, formatDate, avatarHtml, REPORT_REASONS } from '../core/utils.js';
import { errorState, starsHtml, openModal, setBusy, toast, toastError } from '../core/ui.js';
import { icon } from '../core/icons.js';

(async () => {
  const user = await initPage();
  const box = qs('#seller-box');
  try {
    const { profile, cars, reviews } = await get('/showroom');
    document.title = `Showroom ${profile.fullName} | Chỉ bán tại Hà Nội`;
    const s = reviews.summary;
    const areaText = profile.serviceArea || profile.provinceName || 'Hà Nội';
    box.innerHTML = `
      <div class="card mt-6"><div class="card-body profile-head">
        ${avatarHtml(profile.fullName, profile.avatarUrl, 'lg')}
        <div class="grow">
          <div class="row mb-2"><h1 class="mb-0">Showroom ${escapeHtml(profile.fullName)}</h1><span class="badge success">Chỉ bán tại ${escapeHtml(areaText)}</span></div>
          <div class="muted small">${icon('pin')} ${escapeHtml(areaText)} · Bán trực tiếp, không qua trung gian · Hoạt động từ ${escapeHtml(formatDate(profile.memberSince))} · ${profile.activeCars} xe đang bán · ${profile.soldCars} xe đã bán</div>
          ${profile.bio ? `<p class="mt-2 mb-0">${escapeHtml(profile.bio)}</p>` : ''}
        </div>
        <div class="stack" style="gap:8px;align-items:flex-end">
          ${profile.phone ? `<a class="btn" href="tel:${escapeHtml(profile.phone)}">${icon('phone')}Hotline: ${escapeHtml(profile.phone)}</a>` : ''}
          ${user && user.id !== profile.id ? `<button class="btn ghost sm" id="report-user">${icon('flag')}Báo cáo vi phạm</button>` : ''}
        </div>
      </div></div>
      <section class="section"><div class="section-title"><h2>Xe đang bán tại Showroom ${escapeHtml(profile.fullName)}</h2><a href="/cars.html">Xem tất cả</a></div>
        <div class="car-grid" id="seller-cars">${cars.length ? cars.map((c) => carCardHtml(c)).join('') : '<p class="muted">Showroom chưa có xe nào đang hiển thị.</p>'}</div></section>
      <section class="section"><div class="card"><div class="card-header"><h2>Đánh giá từ khách hàng</h2></div><div class="card-body">
        ${s.total ? `<div class="rating-summary mb-4"><div class="text-center"><div class="big">${s.avgRating}</div>${starsHtml(s.avgRating)}<div class="small muted">${s.total} đánh giá</div></div>
          <div class="bar-list">${[5, 4, 3, 2, 1].map((k) => `<div class="bar-row"><div class="bar-label">${k} sao</div><div class="bar-track"><div class="bar-fill" style="width:${s.total ? (s.distribution[k] / s.total) * 100 : 0}%"></div></div><div class="bar-value">${s.distribution[k]}</div></div>`).join('')}</div></div>
          ${reviews.items.map((r) => `<div class="review"><div class="row between"><div class="row">${avatarHtml(r.reviewerName, r.reviewerAvatarUrl, 'sm')}<strong>${escapeHtml(r.reviewerName)}</strong>${starsHtml(r.rating)}</div><span class="small subtle">${escapeHtml(formatDate(r.createdAt))}</span></div>
            <div class="small muted mt-2">Đã mua: ${escapeHtml(r.carTitle)}</div>${r.comment ? `<p class="mt-2 mb-0">${escapeHtml(r.comment)}</p>` : ''}</div>`).join('')}`
    : '<p class="muted mb-0">Chưa có đánh giá. Chỉ khách hàng đã hoàn tất giao dịch tại showroom mới đánh giá được.</p>'}
      </div></div></section>`;
    bindCarCardActions(qs('#seller-cars'));
    const rep = qs('#report-user');
    if (rep) rep.addEventListener('click', () => {
      const modal = openModal({
        title: 'Báo cáo vi phạm',
        bodyHtml: `<div class="stack"><div class="field"><label for="r-reason">Lý do</label><select id="r-reason" class="select">${Object.entries(REPORT_REASONS).filter(([k]) => k !== 'ALREADY_SOLD').map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
          <div class="field"><label for="r-desc">Mô tả thêm</label><textarea id="r-desc" class="textarea" maxlength="1000"></textarea></div></div>`,
        footerHtml: '<button class="btn secondary" data-close type="button">Hủy</button><button class="btn danger" id="r-send" type="button">Gửi báo cáo</button>',
      });
      modal.root.querySelector('#r-send').addEventListener('click', async (e) => {
        setBusy(e.currentTarget, true);
        try {
          await post('/reports', { targetType: 'USER', reportedUserId: profile.id, reason: modal.root.querySelector('#r-reason').value, description: modal.root.querySelector('#r-desc').value.trim() });
          modal.close();
          toast('Đã gửi báo cáo', 'success');
        } catch (err) {
          toastError(err);
          setBusy(e.currentTarget, false);
          if (err.status === 401) window.location.href = loginUrl();
        }
      });
    });
  } catch (err) {
    box.innerHTML = errorState(err);
  }
})();
