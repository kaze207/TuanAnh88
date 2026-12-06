import { initDashboard } from '../../components/dashboard-layout.js';
import { mountTransactionList } from '../../components/transaction-list.js';

(async () => {
  const { main } = await initDashboard({ active: 'transactions', title: 'Giao dịch mua', subtitle: 'Xác nhận giao dịch và đánh giá showroom sau khi nhận xe.' });
  mountTransactionList(main, { role: 'buyer' });
})();
