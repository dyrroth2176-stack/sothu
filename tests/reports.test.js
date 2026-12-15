import { describe, it, expect } from 'vitest';
import {
  buildAllTimeSummary,
  buildAnnualMonthlySeries,
  buildBalanceChangeSeries,
  formatPercent,
  groupByCategory,
  summarizeTransactions,
} from '../src/lib/reports.js';
import { formatYearPeriodLabel, getYearPeriod } from '../src/lib/dates.js';
import { renderDonutSvg } from '../src/charts/donut.js';
import { renderBarsSvg } from '../src/charts/bars.js';
import { renderBalanceLineSvg } from '../src/charts/line.js';

const CATS = new Map([
  ['c-food', { id: 'c-food', name: 'Ăn uống', icon: 'food', color: '#ff8c32' }],
  ['c-move', { id: 'c-move', name: 'Đi lại', icon: 'motorbike', color: '#38d39f' }],
  ['c-rent', { id: 'c-rent', name: 'Tiền nhà', icon: 'home', color: '#ff7a59' }],
  ['c-elec', { id: 'c-elec', name: 'Tiền điện', icon: 'bolt', color: '#ffd166' }],
  ['c-work', { id: 'c-work', name: 'work', icon: 'briefcase', color: '#4da3ff' }],
  ['c-bonus', { id: 'c-bonus', name: 'Tiền thưởng', icon: 'trophy', color: '#ffd166' }],
]);

// 20 khoản mẫu cố định (14 chi tiêu + 6 thu nhập trải qua nhiều tháng năm 2026)
const SAMPLE_20 = [
  // Chi tiêu (14 khoản)
  { id: '1', kind: 'out', date: '2026-01-05', amount: 35000, catId: 'c-food', note: 'Phở' },
  { id: '2', kind: 'out', date: '2026-01-10', amount: 1500000, catId: 'c-rent', note: 'Phòng T1' },
  { id: '3', kind: 'out', date: '2026-02-02', amount: 65000, catId: 'c-move', note: 'Xăng' },
  { id: '4', kind: 'out', date: '2026-02-14', amount: 220000, catId: 'c-elec', note: 'Điện T2' },
  { id: '5', kind: 'out', date: '2026-03-08', amount: 120000, catId: 'c-food', note: 'Ăn nhóm' },
  { id: '6', kind: 'out', date: '2026-04-01', amount: 1500000, catId: 'c-rent', note: 'Phòng T4' },
  { id: '7', kind: 'out', date: '2026-04-12', amount: 45000, catId: 'c-food', note: 'Cơm' },
  { id: '8', kind: 'out', date: '2026-05-20', amount: 80000, catId: 'c-move', note: 'Nhớt' },
  { id: '9', kind: 'out', date: '2026-06-15', amount: 180000, catId: 'c-elec', note: 'Điện T6' },
  { id: '10', kind: 'out', date: '2026-08-03', amount: 55000, catId: 'c-food', note: 'Bún bò' },
  { id: '11', kind: 'out', date: '2026-10-10', amount: 1500000, catId: 'c-rent', note: 'Phòng T10' },
  { id: '12', kind: 'out', date: '2026-11-22', amount: 90000, catId: 'c-move', note: 'Xăng' },
  { id: '13', kind: 'out', date: '2026-12-15', amount: 110000, catId: 'c-food', note: 'Lẩu' },
  { id: '14', kind: 'out', date: '2026-12-20', amount: 250000, catId: 'c-elec', note: 'Điện T12' },
  // Thu nhập (6 khoản)
  { id: '15', kind: 'in', date: '2026-01-20', amount: 2000000, catId: 'c-work', note: 'Ca T1' },
  { id: '16', kind: 'in', date: '2026-03-15', amount: 1800000, catId: 'c-work', note: 'Ca T3' },
  { id: '17', kind: 'in', date: '2026-06-30', amount: 500000, catId: 'c-bonus', note: 'Thưởng' },
  { id: '18', kind: 'in', date: '2026-09-10', amount: 2200000, catId: 'c-work', note: 'Ca T9' },
  { id: '19', kind: 'in', date: '2026-12-10', amount: 2500000, catId: 'c-work', note: 'Ca T12' },
  { id: '20', kind: 'in', date: '2026-12-25', amount: 1000000, catId: 'c-bonus', note: 'Thưởng năm' },
];

// Tính tay:
// Chi: food = 35+120+45+55+110 = 365.000
//      move = 65+80+90 = 235.000
//      rent = 1500+1500+1500 = 4.500.000
//      elec = 220+180+250 = 650.000
//      Tổng chi = 5.750.000
// Thu: work = 2000+1800+2200+2500 = 8.500.000
//      bonus = 500+1000 = 1.500.000
//      Tổng thu = 10.000.000
// Thu chi = +4.250.000

describe('reports.js (20 khoản mẫu cố định)', () => {
  it('tổng các danh mục = tổng chi, % cộng ≈ 100% (sai số ≤ 0,1), khớp tính tay', () => {
    expect(SAMPLE_20).toHaveLength(20);
    const sum = summarizeTransactions(SAMPLE_20);
    expect(sum).toEqual({ income: 10000000, expense: 5750000, net: 4250000 });

    const outGrouped = groupByCategory(SAMPLE_20, CATS, 'out');
    expect(outGrouped.total).toBe(5750000);
    const sumCatsOut = outGrouped.items.reduce((acc, i) => acc + i.amount, 0);
    expect(sumCatsOut).toBe(sum.expense);

    const pctSumOut = outGrouped.items.reduce((acc, i) => acc + i.percent, 0);
    expect(Math.abs(pctSumOut - 100)).toBeLessThanOrEqual(0.11);

    expect(outGrouped.items.map((i) => [i.name, i.amount])).toEqual([
      ['Tiền nhà', 4500000],
      ['Tiền điện', 650000],
      ['Ăn uống', 365000],
      ['Đi lại', 235000],
    ]);

    const inGrouped = groupByCategory(SAMPLE_20, CATS, 'in');
    expect(inGrouped.total).toBe(10000000);
    expect(inGrouped.items.map((i) => [i.name, i.amount, i.percent])).toEqual([
      ['work', 8500000, 85],
      ['Tiền thưởng', 1500000, 15],
    ]);
    expect(formatPercent(33.3)).toBe('33,3%');
  });

  it('báo cáo trong năm T1..T12 và tôn trọng ngày/tháng bắt đầu kỳ', () => {
    const yp = getYearPeriod(2026, 1, 1);
    expect(formatYearPeriodLabel(2026, 1, 1)).toBe('2026 (01/01 - 31/12)');
    const series = buildAnnualMonthlySeries(SAMPLE_20, yp.months);
    expect(series.months).toHaveLength(12);
    expect(series.totalIncome).toBe(10000000);
    expect(series.totalExpense).toBe(5750000);
    expect(series.totalNet).toBe(4250000);
    // Tháng 12: thu 3.500.000, chi 360.000, tổng +3.140.000
    expect(series.months[11]).toMatchObject({
      label: 'T12',
      income: 3500000,
      expense: 360000,
      net: 3140000,
    });

    // Năm tài chính bắt đầu tháng 4, ngày bắt đầu tháng 15
    const customYear = getYearPeriod(2026, 4, 15);
    expect(customYear.start).toBe('2026-04-15');
    expect(customYear.end).toBe('2027-04-14');
    expect(formatYearPeriodLabel(2026, 4, 15)).toBe('2026 (15/04 - 14/04)');
  });

  it('bảng toàn kì và thay đổi số dư theo năm (--₫ cho tháng không có dữ liệu)', () => {
    const allTime = buildAllTimeSummary(SAMPLE_20, 500000);
    expect(allTime).toMatchObject({
      income: 10000000,
      expense: 5750000,
      net: 4250000,
      initialBalance: 500000,
      finalBalance: 4750000,
      firstDate: '2026-01-05',
      lastDate: '2026-12-25',
    });

    const yp = getYearPeriod(2026, 1, 1);
    const bal = buildBalanceChangeSeries(SAMPLE_20, yp.months, 500000);
    expect(bal.openingBalance).toBe(500000);
    // T1: 500k + 2.000k - 1.535k = 965.000
    expect(bal.months[0]).toMatchObject({ hasData: true, balance: 965000 });
    // T7 không có giao dịch -> balance null
    expect(bal.months[6]).toMatchObject({ hasData: false, balance: null });
    // T12 cuối cùng khớp finalBalance = 4.750.000
    expect(bal.months[11]).toMatchObject({ hasData: true, balance: 4750000 });
  });

  it('vẽ SVG donut, cột, đường hợp lệ không lỗi', () => {
    const outGrouped = groupByCategory(SAMPLE_20, CATS, 'out');
    const donutHtml = renderDonutSvg({ items: outGrouped.items, total: outGrouped.total });
    expect(donutHtml).toContain('<svg');
    expect(donutHtml).toContain('Tiền nhà');

    const yp = getYearPeriod(2026, 1, 1);
    const barsHtml = renderBarsSvg({ months: buildAnnualMonthlySeries(SAMPLE_20, yp.months).months, metric: 'expense' });
    expect(barsHtml).toContain('<rect');
    expect(barsHtml).toContain('T12');

    const lineHtml = renderBalanceLineSvg({ months: buildBalanceChangeSeries(SAMPLE_20, yp.months, 0).months });
    expect(lineHtml).toContain('<polyline');
    expect(lineHtml).toContain('<circle');
  });
});
