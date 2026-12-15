import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach } from 'vitest';
import { generateSampleTransactions } from '../scripts/seed-5000.mjs';
import { closeDB, openSothuDB } from '../src/lib/db.js';
import { getMonthPeriod, getYearPeriod } from '../src/lib/dates.js';
import {
  buildAnnualMonthlySeries,
  buildBalanceChangeSeries,
  groupByCategory,
  summarizeTransactions,
} from '../src/lib/reports.js';
import { renderDonutSvg } from '../src/charts/donut.js';
import { renderBarsSvg } from '../src/charts/bars.js';
import { renderBalanceLineSvg } from '../src/charts/line.js';

afterEach(async () => {
  await closeDB();
});

describe('hiệu năng với 5.000 khoản (Mốc 8)', () => {
  it('Lịch (1 tháng) và Báo cáo (tháng/năm/toàn kì + SVG) chạy < 300 ms trên 5.000 khoản', async () => {
    const dbName = `sothu-perf-${Date.now()}`;
    const db = await openSothuDB({ name: dbName });
    const bookId = (await db.get('meta', 'activeBookId')).value;
    const allCats = await db.getAllFromIndex('categories', 'by_book', bookId);
    const outCats = allCats.filter((c) => c.kind === 'out');
    const inCats = allCats.filter((c) => c.kind === 'in');
    const catsById = new Map(allCats.map((c) => [c.id, c]));

    const txs5000 = generateSampleTransactions({
      count: 5000,
      bookId,
      outCatIds: outCats.map((c) => c.id),
      inCatIds: inCats.map((c) => c.id),
      startYear: 2025,
    });

    // Nạp 5.000 khoản vào IndexedDB trong 1 transaction
    const writeTx = db.transaction('transactions', 'readwrite');
    for (const item of txs5000) {
      writeTx.store.put(item);
    }
    await writeTx.done;

    // 1. Đo thời gian mở Lịch 1 tháng (truy vấn index ghép by_book_date + tổng hợp ngày)
    const pMonth = getMonthPeriod(2026, 12, 1);
    const tCal0 = performance.now();
    const monthTxs = await db.getAllFromIndex(
      'transactions',
      'by_book_date',
      IDBKeyRange.bound([bookId, pMonth.start], [bookId, pMonth.end]),
    );
    const monthSum = summarizeTransactions(monthTxs);
    const calMs = performance.now() - tCal0;

    expect(monthTxs.length).toBeGreaterThan(150);
    expect(monthSum.income).toBeGreaterThan(0);
    expect(calMs).toBeLessThan(300);

    // 2. Đo thời gian mở Báo cáo (1 năm + donut + cột + thay đổi số dư từ toàn bộ 5.000 khoản)
    const pYear = getYearPeriod(2026, 1, 1);
    const tRep0 = performance.now();
    const yearTxs = await db.getAllFromIndex(
      'transactions',
      'by_book_date',
      IDBKeyRange.bound([bookId, pYear.start], [bookId, pYear.end]),
    );
    const grouped = groupByCategory(yearTxs, catsById, 'out');
    const bars = buildAnnualMonthlySeries(yearTxs, pYear.months);
    const bal = buildBalanceChangeSeries(txs5000, pYear.months, 0);
    const svgDonut = renderDonutSvg({ items: grouped.items, total: grouped.total });
    const svgBars = renderBarsSvg({ months: bars.months, metric: 'expense' });
    const svgLine = renderBalanceLineSvg({ months: bal.months });
    const repMs = performance.now() - tRep0;

    expect(yearTxs.length).toBeGreaterThan(2000);
    expect(svgDonut).toContain('<svg');
    expect(svgBars).toContain('<svg');
    expect(svgLine).toContain('<svg');
    expect(repMs).toBeLessThan(300);

    db.close();
  });
});
