export function renderFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer) return;
  footer.className = 'site-footer';
  footer.innerHTML = `
    <div class="container">
      <div class="inner">
        <div>
          <a class="logo" href="/"><img class="logo-img" src="/assets/logo/logo-tuananh88.png" alt="TUAN ANH 88"></a>
          <p>Showroom ô tô đã qua sử dụng TUAN ANH 88 — bán trực tiếp, không qua trung gian, chỉ tại Hà Nội.</p>
          <p class="small">Đồ án môn học. Dữ liệu và ảnh xe mẫu chỉ mang tính minh họa.</p>
        </div>
        <div><h4>Mua xe tại Hà Nội</h4><a href="/cars.html">Tất cả xe</a><a href="/map.html">Bản đồ Hà Nội</a><a href="/compare.html">So sánh xe</a><a href="/loan.html">Tính trả góp</a></div>
        <div><h4>Showroom TUAN ANH 88</h4><a href="/seller-profile.html">Trang showroom</a><a href="/market.html">Phân tích thị trường</a><a href="/account/appointments.html">Lịch hẹn xem xe</a></div>
        <div><h4>Hỗ trợ</h4><a href="/account/profile.html">Tài khoản của tôi</a><a href="/forgot-password.html">Quên mật khẩu</a><a href="/account/reports.html">Báo cáo vi phạm</a></div>
      </div>
      <div class="bottom"><span>© ${new Date().getFullYear()} TUAN ANH 88</span><span>Giao dịch an toàn: luôn xem xe trực tiếp trước khi đặt cọc.</span></div>
    </div>`;
}
