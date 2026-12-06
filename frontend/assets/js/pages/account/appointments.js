import { initDashboard } from '../../components/dashboard-layout.js';
import { mountAppointmentList } from '../../components/appointment-list.js';

(async () => {
  const { user, main } = await initDashboard({ active: 'appointments', title: 'Lịch hẹn xem xe', subtitle: 'Các buổi xem xe tại Hà Nội bạn đã đặt với showroom TUAN ANH 88.' });
  mountAppointmentList(main, { role: 'buyer', userId: user.id });
})();
