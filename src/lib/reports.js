// Tổng hợp dữ liệu báo cáo (mục 4.3 đặc tả) — thuần hàm, dễ kiểm thử bằng Vitest.
import { S } from './strings.js';

/**
 * Tính tổng thu, tổng chi và chênh lệch (thu − chi).
 */
export function summarizeTransactions(txs) {
  let income = 0;
  let expense = 0;
  for (const tx of txs) {
    if (tx.kind === 'in') income += tx.amount;
    else if (tx.kind === 'out') expense += tx.amount;
  }
  return { income, expense, net: income - expense };
}

/**
 * Nhóm giao dịch theo danh mục cho một loại ('out' hoặc 'in').
 * Trả về { total, items: [{ catId, name, icon, color, amount, percent, count, transactions }] }.
 */
export function groupByCategory(txs, categoriesById, kind) {
  const map = new Map();
  let total = 0;

  for (const tx of txs) {
    if (tx.kind !== kind) continue;
    total += tx.amount;
    let bucket = map.get(tx.catId);
    if (!bucket) {
      const cat = categoriesById instanceof Map ? categoriesById.get(tx.catId) : categoriesById?.[tx.catId];
      bucket = {
        catId: tx.catId,
        name: cat ? cat.name : S.input.unknownCategory,
        icon: cat ? cat.icon : 'tag',
        color: cat ? cat.color : '#8a8a94',
        amount: 0,
        count: 0,
        transactions: [],
      };
      map.set(tx.catId, bucket);
    }
    bucket.amount += tx.amount;
    bucket.count += 1;
    bucket.transactions.push(tx);
  }

  const items = [...map.values()]
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'vi'))
    .map((item) => {
      item.transactions.sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return (b.createdAt ?? 0) - (a.createdAt ?? 0);
      });
      const rawPct = total > 0 ? (item.amount / total) * 100 : 0;
      return {
        ...item,
        percent: Math.round(rawPct * 10) / 10,
      };
    });

  return { total, items };
}

/**
 * Tổng hợp chuỗi 12 tháng trong năm tài chính cho biểu đồ cột T1..T12.
 */
export function buildAnnualMonthlySeries(txs, yearPeriods) {
  const months = yearPeriods.map((p) => ({
    ...p,
    income: 0,
    expense: 0,
    net: 0,
    count: 0,
  }));

  for (const tx of txs) {
    const slot = months.find((m) => tx.date >= m.start && tx.date <= m.end);
    if (!slot) continue;
    if (tx.kind === 'in') slot.income += tx.amount;
    else if (tx.kind === 'out') slot.expense += tx.amount;
    slot.count += 1;
  }

  let totalIncome = 0;
  let totalExpense = 0;
  for (const m of months) {
    m.net = m.income - m.expense;
    totalIncome += m.income;
    totalExpense += m.expense;
  }

  return {
    months,
    totalIncome,
    totalExpense,
    totalNet: totalIncome - totalExpense,
  };
}

/**
 * Tính báo cáo thay đổi số dư theo 12 tháng trong năm tài chính.
 * Tháng chưa có giao dịch trả về balance = null (hiển thị "--₫").
 */
export function buildBalanceChangeSeries(allBookTxs, yearPeriods, initialBalance = 0) {
  const yearStart = yearPeriods[0].start;
  let running = Number.isFinite(initialBalance) ? Math.trunc(initialBalance) : 0;

  for (const tx of allBookTxs) {
    if (tx.date < yearStart) {
      running += tx.kind === 'in' ? tx.amount : -tx.amount;
    }
  }
  const openingBalance = running;

  const months = yearPeriods.map((p) => {
    let inc = 0;
    let exp = 0;
    let count = 0;
    for (const tx of allBookTxs) {
      if (tx.date >= p.start && tx.date <= p.end) {
        if (tx.kind === 'in') inc += tx.amount;
        else if (tx.kind === 'out') exp += tx.amount;
        count += 1;
      }
    }
    const delta = inc - exp;
    running += delta;
    return {
      ...p,
      hasData: count > 0,
      delta,
      balance: count > 0 ? running : null,
    };
  });

  return { openingBalance, months };
}

/**
 * Tổng hợp bảng báo cáo toàn kì.
 */
export function buildAllTimeSummary(allBookTxs, initialBalance = 0) {
  const { income, expense, net } = summarizeTransactions(allBookTxs);
  const initBal = Number.isFinite(initialBalance) ? Math.trunc(initialBalance) : 0;
  let firstDate = null;
  let lastDate = null;
  for (const tx of allBookTxs) {
    if (!firstDate || tx.date < firstDate) firstDate = tx.date;
    if (!lastDate || tx.date > lastDate) lastDate = tx.date;
  }
  return {
    income,
    expense,
    net,
    initialBalance: initBal,
    finalBalance: initBal + net,
    firstDate,
    lastDate,
    count: allBookTxs.length,
  };
}

/**
 * Định dạng phần trăm tiếng Việt (vd: 33.3 -> "33,3%").
 */
export function formatPercent(pct) {
  return `${Number(pct || 0).toFixed(1).replace('.', ',')}%`;
}
