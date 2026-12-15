import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach } from 'vitest';
import { clampMonthDay, getDueOccurrences } from '../src/lib/recurrence.js';
import {
  closeDB,
  getActiveBookId,
  getCategories,
  listTransactionsByRecurring,
  processRecurringTransactions,
  saveRecurring,
} from '../src/lib/db.js';

afterEach(async () => {
  await closeDB();
});

describe('recurrence.js & định kì (Mốc 5)', () => {
  it('lùi ngày 29–31 về ngày cuối tháng ở tháng ngắn hơn', () => {
    expect(clampMonthDay(2026, 2, 31)).toBe('2026-02-28');
    expect(clampMonthDay(2028, 2, 31)).toBe('2028-02-29'); // năm nhuận
    expect(clampMonthDay(2026, 4, 31)).toBe('2026-04-30');
    expect(clampMonthDay(2026, 1, 31)).toBe('2026-01-31');
  });

  it('sinh đúng các ngày đến hạn hàng tháng và không trùng lặp khi đã sinh', () => {
    const rule = {
      rule: { freq: 'monthly', day: 31, interval: 1 },
      start: '2026-01-31',
      end: '2026-04-30',
      lastGenerated: null,
    };

    const firstBatch = getDueOccurrences(rule, '2026-03-15');
    expect(firstBatch).toEqual(['2026-01-31', '2026-02-28']);

    const secondBatch = getDueOccurrences({ ...rule, lastGenerated: '2026-02-28' }, '2026-05-10');
    expect(secondBatch).toEqual(['2026-03-31', '2026-04-30']);

    const thirdBatch = getDueOccurrences({ ...rule, lastGenerated: '2026-04-30' }, '2026-06-01');
    expect(thirdBatch).toEqual([]);
  });

  it('sinh đúng mẫu lặp hàng tuần theo thứ đã chọn', () => {
    const rule = {
      rule: { freq: 'weekly', weekdays: [1, 3, 5], interval: 1 }, // T2, T4, T6
      start: '2026-12-14', // Thứ 2
      end: null,
      lastGenerated: null,
    };
    const dates = getDueOccurrences(rule, '2026-12-20');
    expect(dates).toEqual(['2026-12-14', '2026-12-16', '2026-12-18']);
  });

  it('processRecurringTransactions tự sinh đúng số khoản và không sinh trùng lần chạy sau', async () => {
    const bookId = await getActiveBookId();
    const outCats = await getCategories(bookId, 'out');
    const saved = await saveRecurring({
      bookId,
      name: 'Tiền phòng',
      kind: 'out',
      amount: 1500000,
      catId: outCats[outCats.length - 1].id,
      note: 'Trọ',
      rule: { freq: 'monthly', day: 31, interval: 1 },
      start: '2026-01-31',
      end: null,
    });

    const n1 = await processRecurringTransactions('2026-03-01', bookId);
    expect(n1).toBe(2); // 2026-01-31 và 2026-02-28

    // Chạy lại cùng ngày -> không sinh trùng
    const n2 = await processRecurringTransactions('2026-03-01', bookId);
    expect(n2).toBe(0);

    const txs = await listTransactionsByRecurring(bookId, saved.id);
    expect(txs.map((t) => t.date).sort()).toEqual(['2026-01-31', '2026-02-28']);
  });
});
