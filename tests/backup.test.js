import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach } from 'vitest';
import {
  UTF8_BOM,
  buildTransactionsCsv,
  computeStableDataHash,
  exportBackupData,
  parseBackupJson,
  restoreBackupData,
} from '../src/lib/backup.js';
import { hashPin, isValidPinFormat, verifyPin } from '../src/lib/pin.js';
import {
  addTransaction,
  clearAllData,
  closeDB,
  createBook,
  getActiveBookId,
  getCategories,
  saveBudgetsForMonth,
  saveRecurring,
  setSetting,
} from '../src/lib/db.js';

afterEach(async () => {
  await closeDB();
});

describe('backup.js & pin.js (Mốc 5)', () => {
  it('tạo dữ liệu mẫu -> xuất JSON -> xóa sạch -> khôi phục -> hash tổng y hệt', async () => {
    const book1 = await getActiveBookId();
    const outCats1 = await getCategories(book1, 'out');
    const inCats1 = await getCategories(book1, 'in');

    await addTransaction({
      bookId: book1,
      kind: 'out',
      date: '2026-12-10',
      amount: 45000,
      catId: outCats1[0].id,
      note: 'Bún chả',
    });
    await addTransaction({
      bookId: book1,
      kind: 'in',
      date: '2026-12-11',
      amount: 350000,
      catId: inCats1[0].id,
      note: 'Ca tối',
    });
    await saveBudgetsForMonth(book1, '2026-12', { total: 3000000, byCat: { [outCats1[0].id]: 1200000 } });
    await saveRecurring({
      bookId: book1,
      name: 'Tiền nhà',
      kind: 'out',
      amount: 1500000,
      catId: outCats1[outCats1.length - 1].id,
      note: 'Trọ tháng',
      rule: { freq: 'monthly', day: 5, interval: 1 },
      start: '2026-12-05',
    });

    // Tạo thêm sổ thứ 2 để kiểm tra nhiều sổ
    const book2 = await createBook('Chạy xe');
    const inCats2 = await getCategories(book2.id, 'in');
    await addTransaction({
      bookId: book2.id,
      kind: 'in',
      date: '2026-12-12',
      amount: 420000,
      catId: inCats2[0].id,
      note: 'Cuốc đêm',
    });
    await setSetting('theme', 'long-night');
    await setSetting('currencySeparator', ',');

    // Xuất JSON và tính hash trước khi xóa
    const beforeDump = await exportBackupData();
    const hashBefore = await computeStableDataHash(beforeDump);
    const jsonText = JSON.stringify(beforeDump);

    // Xóa toàn bộ dữ liệu
    await clearAllData();
    const wipedDump = await exportBackupData();
    const hashWiped = await computeStableDataHash(wipedDump);
    expect(hashWiped).not.toBe(hashBefore);

    // Khôi phục lại từ JSON
    const parsed = parseBackupJson(jsonText);
    expect(parsed.counts.books).toBe(2);
    expect(parsed.counts.transactions).toBe(3);
    await restoreBackupData(parsed);

    const afterDump = await exportBackupData();
    const hashAfter = await computeStableDataHash(afterDump);
    expect(hashAfter).toBe(hashBefore);
  });

  it('xuất CSV có BOM UTF-8 và thoát ký tự đặc biệt đúng chuẩn Excel', () => {
    const cats = new Map([['c1', { id: 'c1', name: 'Ăn uống' }]]);
    const txs = [
      { id: '1', kind: 'out', date: '2026-12-15', amount: 45000, catId: 'c1', note: 'Cơm, "trứng"' },
      { id: '2', kind: 'in', date: '2026-12-16', amount: 300000, catId: 'c1', note: 'work' },
    ];
    const csv = buildTransactionsCsv(txs, cats);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv).toContain('15/12/2026,Chi tiêu,Ăn uống,-45000,"Cơm, ""trứng"""');
    expect(csv).toContain('16/12/2026,Thu nhập,Ăn uống,300000,work');
  });

  it('băm và kiểm tra mã PIN 4 số bằng SHA-256', async () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('abcd')).toBe(false);

    const h = await hashPin('2468');
    expect(h).toHaveLength(64);
    expect(await verifyPin('2468', h)).toBe(true);
    expect(await verifyPin('0000', h)).toBe(false);
  });
});
