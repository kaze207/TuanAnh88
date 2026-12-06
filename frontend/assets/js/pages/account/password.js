import { initDashboard } from '../../components/dashboard-layout.js';
import { post } from '../../core/api.js';
import { qs, formToObject, showFieldErrors } from '../../core/utils.js';
import { toast, toastError, setBusy } from '../../core/ui.js';

(async () => {
  const { main } = await initDashboard({ active: 'password', title: 'Đổi mật khẩu', subtitle: 'Sau khi đổi, các thiết bị khác đang đăng nhập sẽ bị đăng xuất.' });
  main.innerHTML = `
    <form class="card card-body" id="pw-form" novalidate style="max-width:520px">
      <div class="stack">
        <div class="field"><label for="currentPassword" class="required">Mật khẩu hiện tại</label><input id="currentPassword" name="currentPassword" type="password" class="input" autocomplete="current-password" required maxlength="72"></div>
        <div class="field"><label for="newPassword" class="required">Mật khẩu mới</label><input id="newPassword" name="newPassword" type="password" class="input" autocomplete="new-password" required minlength="8" maxlength="72"><div class="hint">Ít nhất 8 ký tự, có cả chữ và số, khác mật khẩu hiện tại.</div></div>
        <div class="field"><label for="confirmPassword" class="required">Nhập lại mật khẩu mới</label><input id="confirmPassword" name="confirmPassword" type="password" class="input" autocomplete="new-password" required maxlength="72"></div>
      </div>
      <div class="form-actions"><button type="submit" class="btn">Đổi mật khẩu</button></div>
    </form>`;
  qs('#pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = qs('button[type="submit"]', form);
    setBusy(btn, true, 'Đang lưu...');
    try {
      await post('/auth/change-password', formToObject(form));
      form.reset();
      showFieldErrors(form, []);
      toast('Đã đổi mật khẩu', 'success');
    } catch (err) {
      toastError(err);
      if (err.details) showFieldErrors(form, err.details);
    } finally {
      setBusy(btn, false);
    }
  });
})();
