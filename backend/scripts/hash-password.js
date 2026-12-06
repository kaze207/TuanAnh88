'use strict';
/**
 * Tạo mã băm bcrypt cho một mật khẩu (dùng khi muốn đặt lại mật khẩu Admin trực tiếp trong SSMS).
 * Cách dùng: npm run hash -- "MatKhauMoi@123"
 * Sau đó trong SSMS: UPDATE dbo.Users SET PasswordHash = '<mã băm>', TokenVersion = TokenVersion + 1 WHERE Email = 'admin1@carmarket.vn';
 */
const bcrypt = require('bcryptjs');

const password = process.argv[2];
if (!password || password.length < 8) {
  console.error('Cách dùng: npm run hash -- "MatKhauMoi@123"  (tối thiểu 8 ký tự)');
  process.exit(1);
}
console.log(bcrypt.hashSync(password, 10));
