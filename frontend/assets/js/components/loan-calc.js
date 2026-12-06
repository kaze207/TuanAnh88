// Tính khoản vay mua xe theo hai cách phổ biến ở Việt Nam
// - Dư nợ giảm dần: gốc trả đều mỗi tháng, lãi tính trên dư nợ còn lại (tháng đầu trả nhiều nhất)
// - Trả góp đều (niên kim): số tiền mỗi tháng bằng nhau

export function calculateLoan({ price, downPayment, annualRate, months, method = 'declining' }) {
  const principal = Math.max(0, Number(price) - Number(downPayment));
  const n = Math.max(1, Math.round(Number(months)));
  const r = Math.max(0, Number(annualRate)) / 100 / 12;
  const schedule = [];
  let balance = principal;
  let totalInterest = 0;

  if (method === 'annuity') {
    const payment = r === 0 ? principal / n : (principal * r) / (1 - (1 + r) ** -n);
    for (let k = 1; k <= n; k += 1) {
      const interest = balance * r;
      const principalPart = payment - interest;
      balance = Math.max(0, balance - principalPart);
      totalInterest += interest;
      schedule.push({ month: k, principal: principalPart, interest, payment, balance });
    }
  } else {
    const principalPart = principal / n;
    for (let k = 1; k <= n; k += 1) {
      const interest = balance * r;
      const payment = principalPart + interest;
      balance = Math.max(0, balance - principalPart);
      totalInterest += interest;
      schedule.push({ month: k, principal: principalPart, interest, payment, balance });
    }
  }
  return {
    principal,
    totalInterest,
    totalPayment: principal + totalInterest,
    firstPayment: schedule.length ? schedule[0].payment : 0,
    lastPayment: schedule.length ? schedule[schedule.length - 1].payment : 0,
    schedule,
  };
}
