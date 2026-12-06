import { initDashboard } from '../../components/dashboard-layout.js';
import { get, put, upload } from '../../core/api.js';
import { getCurrentUser } from '../../core/auth.js';
import { escapeHtml, qs, formToObject, showFieldErrors, avatarHtml, formatDate, ROLE_LABELS } from '../../core/utils.js';
import { toast, toastError, setBusy, errorState } from '../../core/ui.js';
import { icon } from '../../core/icons.js';

(async () => {
  const { user, main } = await initDashboard({ active: 'profile', title: 'Hồ sơ cá nhân', subtitle: 'Thông tin này giúp showroom liên hệ khi bạn đặt lịch xem xe.' });
  const params = new URLSearchParams(window.location.search);
  let profile;
  let catalog;
  try {
    [profile, catalog] = await Promise.all([get('/users/me'), get('/catalog')]);
  } catch (err) {
    main.innerHTML = errorState(err);
    return;
  }
  const showroomNotice = user.isSeller
    ? `<div class="alert success">${icon('check')} Tài khoản Showroom TUAN ANH 88 (duy nhất được bán xe tại Hà Nội). <a href="/seller/car-form.html">Thêm xe mới</a></div>`
    : `<div class="alert info">${icon('shield')} Toàn bộ xe trên website thuộc sở hữu showroom <strong>TUAN ANH 88</strong>, bán trực tiếp tại Hà Nội, không qua trung gian.</div>`;
  main.innerHTML = `
    ${params.get('welcome') ? '<div class="alert success mb-4">Chào mừng bạn đến với TUAN ANH 88! Hãy hoàn thiện hồ sơ để đặt lịch xem xe thuận tiện hơn.</div>' : ''}
    <div class="profile-grid">
      <div class="card card-body avatar-box">
        <div id="avatar-preview">${avatarHtml(profile.fullName, profile.avatarUrl, 'lg')}</div>
        <label class="btn secondary sm" for="avatar-input">${icon('upload')}Đổi ảnh đại diện</label>
        <input type="file" id="avatar-input" accept="image/jpeg,image/png,image/webp" class="sr-only">
        <p class="hint mt-2">JPG, PNG hoặc WebP, tối đa 5 MB</p>
        <hr><div class="small muted text-center">Vai trò: ${escapeHtml(user.roles.map((r) => ROLE_LABELS[r] || r).join(', '))}<br>Tham gia ${escapeHtml(formatDate(profile.createdAt))}</div>
      </div>
      <div class="stack">
        ${showroomNotice}
        <div class="stat-grid">
          <a class="stat" href="/account/favorites.html"><div class="label">Xe yêu thích</div><div class="value">${profile.stats.favoriteCount}</div></a>
          <a class="stat" href="/account/appointments.html"><div class="label">Lịch hẹn đang mở</div><div class="value">${profile.stats.activeAppointmentCount}</div></a>
          <a class="stat ${profile.stats.pendingTransactionCount ? 'attention' : ''}" href="/account/transactions.html"><div class="label">Giao dịch chờ xác nhận</div><div class="value">${profile.stats.pendingTransactionCount}</div></a>
        </div>
        <form class="card card-body" id="profile-form" novalidate>
          <h2 class="mb-4">Thông tin cá nhân</h2>
          <div class="form-grid">
            <div class="field"><label for="fullName" class="required">Họ và tên</label><input id="fullName" name="fullName" class="input" required maxlength="100" value="${escapeHtml(profile.fullName)}"></div>
            <div class="field"><label for="email">Email đăng nhập</label><input id="email" class="input" value="${escapeHtml(profile.email)}" disabled></div>
            <div class="field"><label for="phone">Số điện thoại</label><input id="phone" name="phone" type="tel" class="input" maxlength="13" value="${escapeHtml(profile.phone || '')}" placeholder="0912345678"></div>
            <div class="field"><label for="provinceId">Khu vực hoạt động</label><select id="provinceId" name="provinceId" class="select">
              ${catalog.provinces.map((p) => `<option value="${p.id}" ${p.id === profile.provinceId || catalog.provinces.length === 1 ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}</select></div>
            <div class="field full"><label for="bio">Giới thiệu ngắn</label><textarea id="bio" name="bio" class="textarea" maxlength="500" placeholder="Ví dụ: thuận tiện xem xe cuối tuần tại Hà Nội.">${escapeHtml(profile.bio || '')}</textarea></div>
          </div>
          <div class="form-actions"><button type="submit" class="btn">Lưu thay đổi</button></div>
        </form>
      </div>
    </div>`;

  qs('#profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = qs('button[type="submit"]', form);
    setBusy(btn, true, 'Đang lưu...');
    try {
      const data = formToObject(form);
      data.provinceId = data.provinceId ? Number(data.provinceId) : null;
      await put('/users/me', data);
      showFieldErrors(form, []);
      toast('Đã lưu thay đổi', 'success');
      await getCurrentUser(true);
    } catch (err) {
      toastError(err);
      if (err.details) showFieldErrors(form, err.details);
    } finally {
      setBusy(btn, false);
    }
  });

  qs('#avatar-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast('Ảnh tối đa 5 MB', 'error'); return; }
    const form = new FormData();
    form.append('avatar', file);
    try {
      const r = await upload('/users/me/avatar', form);
      qs('#avatar-preview').innerHTML = avatarHtml(profile.fullName, r.avatarUrl, 'lg');
      toast('Đã đổi ảnh đại diện', 'success');
    } catch (err) {
      toastError(err);
    }
  });
})();
