import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach } from 'vitest';
import { computeBudgetProgress } from '../src/lib/budgets.js';
import {
  addCategory,
  addTransaction,
  closeDB,
  countTransactionsByCategory,
  deleteCategory,
  deleteTransaction,
  getActiveBookId,
  getBudgetsForMonth,
  getCategories,
  getTransaction,
  reorderCategories,
  saveBudgetsForMonth,
} from '../src/lib/db.js';

afterEach(async () => {
  await closeDB();
});

describe('budgets.js & quản lý danh mục (Mốc 4)', () => {
  it('tính tiến độ ngân sách, vượt 100% và công tắc bao gồm chi chưa đặt ngân sách', () => {
    const categories = [
      { id: 'c1', name: 'Ăn uống', icon: 'food', color: '#ff8c32' },
      { id: 'c2', name: 'Đi lại', icon: 'motorbike', color: '#38d39f' },
    ];
    const transactions = [
      { id: 't1', kind: 'out', amount: 1200000, catId: 'c1' },
      { id: 't2', kind: 'out', amount: 300000, catId: 'c2' },
      { id: 't3', kind: 'in', amount: 5000000, catId: 'w1' },
    ];
    const budgets = { total: 1000000, byCat: { c1: 1000000 } };

    // Bật includeUnset -> tổng chi = 1.500.000 > 1.000.000 (150%)
    const progOn = computeBudgetProgress({ categories, transactions, budgets, includeUnset: true });
    expect(progOn.totalBudget).toBe(1000000);
    expect(progOn.totalSpent).toBe(1500000);
    expect(progOn.totalRemaining).toBe(-500000);
    expect(progOn.totalPercent).toBe(150);
    expect(progOn.isOver).toBe(true);
    expect(progOn.items[0]).toMatchObject({ spent: 1200000, remaining: -200000, percent: 120, isOver: true });
    expect(progOn.items[1]).toMatchObject({ budgetAmount: null, spent: 300000, remaining: null, isOver: false });

    // Tắt includeUnset -> chỉ tính chi của c1 (1.200.000)
    const progOff = computeBudgetProgress({ categories, transactions, budgets, includeUnset: false });
    expect(progOff.totalSpent).toBe(1200000);
    expect(progOff.totalRemaining).toBe(-200000);
  });

  it('ngân sách theo tháng tự kế thừa từ tháng trước đó', async () => {
    const bookId = await getActiveBookId();
    const outCats = await getCategories(bookId, 'out');
    const c1 = outCats[0].id;

    await saveBudgetsForMonth(bookId, '2026-11', { total: 2000000, byCat: { [c1]: 800000 } });

    // Tháng 12 chưa đặt -> kế thừa từ 2026-11
    const dec = await getBudgetsForMonth(bookId, '2026-12');
    expect(dec.inheritedFrom).toBe('2026-11');
    expect(dec.total).toBe(2000000);
    expect(dec.byCat[c1]).toBe(800000);

    // Khi đặt riêng tháng 12 -> không còn kế thừa
    await saveBudgetsForMonth(bookId, '2026-12', { total: 2500000, byCat: { [c1]: 900000 } });
    const decOwn = await getBudgetsForMonth(bookId, '2026-12');
    expect(decOwn.inheritedFrom).toBeNull();
    expect(decOwn.total).toBe(2500000);
  });

  it('tạo, đổi thứ tự và xóa danh mục (chuyển khoản sang danh mục khác)', async () => {
    const bookId = await getActiveBookId();
    const initial = await getCategories(bookId, 'out');
    const firstId = initial[0].id;
    const secondId = initial[1].id;

    // Đổi thứ tự: đưa danh mục 2 lên đầu
    await reorderCategories([secondId, firstId, ...initial.slice(2).map((c) => c.id)]);
    const reordered = await getCategories(bookId, 'out');
    expect(reordered[0].id).toBe(secondId);
    expect(reordered[1].id).toBe(firstId);

    // Tạo danh mục mới + thêm khoản gắn vào danh mục đó
    const created = await addCategory({ bookId, kind: 'out', name: 'Thú cưng', icon: 'piggy', color: '#4da3ff' });
    const tx = await addTransaction({
      bookId,
      kind: 'out',
      date: '2026-12-15',
      amount: 50000,
      catId: created.id,
      note: 'Hạt mèo',
    });
    expect(await countTransactionsByCategory(bookId, created.id)).toBe(1);

    // Xóa không chọn danh mục chuyển -> báo lỗi
    await expect(deleteCategory(created.id, { bookId })).rejects.toThrow();

    // Xóa có chuyển sang firstId -> khoản tự chuyển và danh mục biến mất
    await deleteCategory(created.id, { bookId, reassignToCatId: firstId });
    const updatedTx = await getTransaction(tx.id);
    expect(updatedTx.catId).toBe(firstId);
    const afterCats = await getCategories(bookId, 'out');
    expect(afterCats.some((c) => c.id === created.id)).toBe(false);

    await deleteTransaction(tx.id);
  });
});
