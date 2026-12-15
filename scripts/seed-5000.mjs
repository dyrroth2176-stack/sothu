// Script dev sinh 5.000 khoản mẫu để kiểm thử hiệu năng (KHÔNG đưa vào bản build).
// Chạy thử độc lập: node scripts/seed-5000.mjs [số-khoản]

export function generateSampleTransactions({
  count = 5000,
  bookId = 'perf-book',
  outCatIds = ['c-out-1', 'c-out-2', 'c-out-3', 'c-out-4', 'c-out-5'],
  inCatIds = ['c-in-work', 'c-in-bonus'],
  startYear = 2025,
} = {}) {
  const list = new Array(count);
  const baseMs = new Date(startYear, 0, 1, 12, 0, 0, 0).getTime();
  const totalDays = 730; // 2 năm

  for (let i = 0; i < count; i++) {
    const dayOffset = i % totalDays;
    const d = new Date(baseMs + dayOffset * 86400000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const isIncome = i % 4 === 0;
    const catPool = isIncome ? inCatIds : outCatIds;
    const catId = catPool[i % catPool.length];
    const amount = isIncome ? 150000 + (i % 8) * 50000 : 25000 + (i % 15) * 15000;

    list[i] = {
      id: `perf-tx-${i}`,
      bookId,
      kind: isIncome ? 'in' : 'out',
      date: `${y}-${m}-${day}`,
      amount,
      catId,
      note: isIncome ? `Ca ${i % 12}` : `Khoản chi ${i % 30}`,
      createdAt: baseMs + i * 1000,
      updatedAt: baseMs + i * 1000,
    };
  }
  return list;
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  const n = Number(process.argv[2]) || 5000;
  const t0 = performance.now();
  const sample = generateSampleTransactions({ count: n });
  const ms = (performance.now() - t0).toFixed(1);
  console.log(`Đã sinh ${sample.length} khoản mẫu trong ${ms} ms (${sample[0].date} .. ${sample[sample.length - 1].date}).`);
}
