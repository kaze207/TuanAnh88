import { initDashboard } from '../../components/dashboard-layout.js';
import { mountAppointmentList } from '../../components/appointment-list.js';

(async () => {
  const { user, main } = await initDashboard({ active: 'seller-appointments', title: 'Lịch hẹn với khách', subtitle: 'Xác nhận hoặc từ chối lịch xem xe. Hệ thống tự kiểm tra trùng khung giờ khi bạn xác nhận.' });
  mountAppointmentList(main, { role: 'seller', userId: user.id });
})();
