import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach } from 'vitest';
import { getDefaultDate } from '../src/lib/dates.js';
import {
  computeDailyGoalProgress,
  computeFundProgress,
  computeMonthlyGoalAndStats,
  findWorkCategoryIds,
} from '../src/lib/goals.js';
import {
  closeDB,
  contributeToFund,
  deleteFund,
  deleteTransaction,
  getActiveBookId,
  getCategories,
  getTransaction,
  listFunds,
  saveFund,
} from '../src/lib/db.js';

afterEach(async () => {
  await closeDB();
});

describe('goals.js & giờ chốt ca đêm (Mốc 7)', () => {
  it('lúc 02:00 ngày 16 với giờ chốt 05:00 -> ngày mặc định là ngày 15', () => {
    const dt = new Date(2026, 11, 16, 2, 0, 0);
    expect(getDefaultDate(dt, '05:00')).toBe('2026-12-15');
    expect(getDefaultDate(new Date(2026, 11, 16, 5, 0, 0), '05:00')).toBe('2026-12-16');
  });

  it('tính mục tiêu ngày (chỉ thu work vs thu − chi), mục tiêu tháng, dự báo và thống kê', () => {
    const cats = [
      { id: 'w1', kind: 'in', name: 'work', systemKey: 'work' },
      { id: 'b1', kind: 'in', name: 'Tiền thưởng' },
      { id: 'f1', kind: 'out', name: 'Ăn uống' },
    ];
    const workIds = findWorkCategoryIds(cats);
    const txs = [
      { id: '1', kind: 'in', date: '2026-12-01', amount: 350000, catId: 'w1' },
      { id: '2', kind: 'in', date: '2026-12-02', amount: 200000, catId: 'w1' },
      { id: '3', kind: 'in', date: '2026-12-02', amount: 100000, catId: 'b1' },
      { id: '4', kind: 'out', date: '2026-12-02', amount: 50000, catId: 'f1' },
      { id: '5', kind: 'in', date: '2026-12-03', amount: 450000, catId: 'w1' },
    ];

    // Ngày 02/12: chế độ mặc định "work" chỉ tính 200k (không cộng Tiền thưởng 100k)
    const dayWork = computeDailyGoalProgress({
      transactions: txs,
      workCatIds: workIds,
      dateKey: '2026-12-02',
      dailyGoal: 300000,
      mode: 'work',
    });
    expect(dayWork).toMatchObject({ achieved: 200000, target: 300000, remaining: 100000, met: false });

    // Chế độ net: 300k - 50k = 250k
    const dayNet = computeDailyGoalProgress({
      transactions: txs,
      workCatIds: workIds,
      dateKey: '2026-12-02',
      dailyGoal: 300000,
      mode: 'net',
    });
    expect(dayNet.achieved).toBe(250000);

    // Mục tiêu tháng 12 (31 ngày * 300k = 9.300.000), tới ngày 03/12 đã gom 1.000.000 từ work
    const monthly = computeMonthlyGoalAndStats({
      transactions: txs,
      workCatIds: workIds,
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
      todayKey: '2026-12-03',
      dailyGoal: 300000,
      mode: 'work',
    });
    expect(monthly.monthlyTarget).toBe(9300000);
    expect(monthly.collected).toBe(1000000);
    expect(monthly.daysMetGoal).toBe(2); // ngày 01 (350k) và ngày 03 (450k)
    expect(monthly.bestDay).toEqual({ date: '2026-12-03', amount: 450000 });
    expect(monthly.forecast).toBeGreaterThan(9000000);
  });

  it('nạp quỹ riêng tạo khoản chi danh mục "Tiết kiệm" gắn fundId và tính gợi ý mỗi ngày', async () => {
    const bookId = await getActiveBookId();
    const fund = await saveFund({
      bookId,
      name: 'Học phí HK I',
      target: 3000000,
      deadline: '2026-12-25',
    });

    const { fund: updated, transaction } = await contributeToFund({
      bookId,
      fundId: fund.id,
      amount: 1000000,
      date: '2026-12-15',
      note: 'Đợt 1',
    });

    expect(transaction.fundId).toBe(fund.id);
    expect(transaction.kind).toBe('out');
    const outCats = await getCategories(bookId, 'out');
    const txCat = outCats.find((c) => c.id === transaction.catId);
    expect(txCat?.name).toBe('Tiết kiệm');

    const storedTx = await getTransaction(transaction.id);
    expect(storedTx?.fundId).toBe(fund.id);

    const prog = computeFundProgress(updated, '2026-12-15');
    expect(prog).toMatchObject({
      saved: 1000000,
      target: 3000000,
      remaining: 2000000,
      daysLeft: 10,
      suggestedPerDay: 200000,
    });

    await deleteFund(fund.id);
    await deleteTransaction(transaction.id);
    expect((await listFunds(bookId)).some((f) => f.id === fund.id)).toBe(false);
  });
});
