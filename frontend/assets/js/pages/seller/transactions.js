import { initDashboard } from '../../components/dashboard-layout.js';
import { mountTransactionList } from '../../components/transaction-list.js';

(async () => {
  const { main } = await initDashboard({ active: 'seller-transactions', title: 'Giao dịch bán', subtitle: 'Giao dịch hoàn thành khi người mua xác nhận đã nhận xe.' });
  mountTransactionList(main, { role: 'seller' });
})();
