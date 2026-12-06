// Đăng nhập, đăng ký, quên mật khẩu, đặt lại mật khẩu (một tệp cho 4 trang, chọn theo data-page)
import { initPage } from '../components/page.js';
import { post } from '../core/api.js';
import { getCurrentUser, safeNext } from '../core/auth.js';
import { qs, formToObject, showFieldErrors, escapeHtml } from '../core/utils.js';
import { setBusy, toast } from '../core/ui.js';

const page = document.body.dataset.page;
const next = safeNext(new URLSearchParams(window.location.search).get('next'), '/');

function showError(form, err) {
  const box = qs('.form-error', form);
  box.textContent = err.message;
  box.classList.remove('hidden');
  if (err.details) showFieldErrors(form, err.details);
}

function clearError(form) {
  qs('.form-error', form).classList.add('hidden');
  showFieldErrors(form, []);
}

function bindPasswordToggles() {
  document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.togglePass);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Ẩn' : 'Hiện';
    });
  });
}

async function login() {
  const form = qs('#login-form');
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (isLocal) {
    const demo = qs('#demo-accounts');
    demo.classList.remove('hidden');
    demo.addEventListener('click', (e) => {
      const b = e.target.closest('[data-email]');
      if (!b) return;
      form.email.value = b.dataset.email;
      form.password.value = b.dataset.password;
    });
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(form);
    const btn = qs('button[type="submit"]', form);
    setBusy(btn, true, 'Đang đăng nhập...');
    try {
      const { user } = await post('/auth/login', formToObject(form));
      toast(`Xin chào ${user.fullName}`, 'success');
      const target = next !== '/' ? next : user.isAdminArea ? '/admin/index.html' : '/';
      window.location.href = target;
    } catch (err) {
      showError(form, err);
      setBusy(btn, false);
    }
  });
}

async function register() {
  const form = qs('#register-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(form);
    const data = formToObject(form);
    data.acceptTerms = form.acceptTerms.checked;
    if (data.password !== data.confirmPassword) {
      showError(form, { message: 'Xác nhận mật khẩu không khớp', details: [{ field: 'confirmPassword', message: 'Xác nhận mật khẩu không khớp' }] });
      return;
    }
    const btn = qs('button[type="submit"]', form);
    setBusy(btn, true, 'Đang tạo tài khoản...');
    try {
      await post('/auth/register', data);
      toast('Tạo tài khoản thành công', 'success');
      window.location.href = next !== '/' ? next : '/account/profile.html?welcome=1';
    } catch (err) {
      showError(form, err);
      setBusy(btn, false);
    }
  });
}

async function forgot() {
  const form = qs('#forgot-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(form);
    const btn = qs('button[type="submit"]', form);
    setBusy(btn, true, 'Đang gửi...');
    try {
      const r = await post('/auth/forgot-password', formToObject(form));
      const box = qs('#forgot-result');
      box.innerHTML = `<div class="alert success">${escapeHtml(r.message)}</div>${r.devResetUrl
        ? `<div class="alert warning mt-4">Máy chủ chưa cấu hình gửi email (chế độ chạy thử). Liên kết đặt lại mật khẩu: <a href="${escapeHtml(r.devResetUrl)}">${escapeHtml(r.devResetUrl)}</a></div>` : ''}`;
      form.classList.add('hidden');
    } catch (err) {
      showError(form, err);
    } finally {
      setBusy(btn, false);
    }
  });
}

async function reset() {
  const form = qs('#reset-form');
  const token = new URLSearchParams(window.location.search).get('token') || '';
  form.token.value = token;
  if (!/^[a-f0-9]{64}$/.test(token)) {
    showError(form, { message: 'Liên kết đặt lại mật khẩu không hợp lệ. Hãy yêu cầu liên kết mới.' });
    qs('button[type="submit"]', form).disabled = true;
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(form);
    const btn = qs('button[type="submit"]', form);
    setBusy(btn, true, 'Đang lưu...');
    try {
      await post('/auth/reset-password', formToObject(form));
      toast('Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.', 'success');
      setTimeout(() => { window.location.href = '/login.html'; }, 1200);
    } catch (err) {
      showError(form, err);
      setBusy(btn, false);
    }
  });
}

(async () => {
  const user = await getCurrentUser();
  if (user && ['login', 'register'].includes(page)) {
    window.location.replace(next !== '/' ? next : '/');
    return;
  }
  await initPage({ chatbot: false });
  bindPasswordToggles();
  if (page === 'login') login();
  if (page === 'register') register();
  if (page === 'forgot') forgot();
  if (page === 'reset') reset();
})();
