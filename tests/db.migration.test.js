import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach } from 'vitest';
import {
  MIGRATIONS,
  SCHEMA_VERSION,
  STORE_NAMES,
  addTransaction,
  closeDB,
  deleteTransaction,
  getActiveBookId,
  getAllSettings,
  getCategories,
  getNoteSuggestions,
  getTransactionsByDateRange,
  listRecentTransactions,
  openSothuDB,
  setSetting,
  updateTransaction,
} from '../src/lib/db.js';
import { S } from '../src/lib/strings.js';

function uniqueDbName(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

afterEach(async () => {
  await closeDB();
});

describe('db.js & migration', () => {
  it('khởi tạo đủ 9 store, schemaVersion = 1 và danh mục mặc định đúng thứ tự', async () => {
    const name = uniqueDbName('sothu-init');
    const db = await openSothuDB({ name });

    for (const storeName of STORE_NAMES) {
      expect(db.objectStoreNames.contains(storeName)).toBe(true);
    }

    const schemaMeta = await db.get('meta', 'schemaVersion');
    expect(schemaMeta).toEqual({ key: 'schemaVersion', value: SCHEMA_VERSION });

    const activeBook = await db.get('meta', 'activeBookId');
    expect(activeBook?.value).toBeTruthy();

    const cats = await db.getAllFromIndex('categories', 'by_book', activeBook.value);
    const outCats = cats.filter((c) => c.kind === 'out').sort((a, b) => a.order - b.order);
    const inCats = cats.filter((c) => c.kind === 'in').sort((a, b) => a.order - b.order);

    expect(outCats.map((c) => c.name)).toEqual(S.defaultCategories.out);
    expect(inCats.map((c) => c.name)).toEqual(S.defaultCategories.in);
    expect(inCats[0].name).toBe('work');

    db.close();
  });

  it('mở lại DB không nhân bản dữ liệu mặc định và giữ nguyên giao dịch', async () => {
    const name = uniqueDbName('sothu-reopen');
    const db1 = await openSothuDB({ name });
    const bookId = (await db1.get('meta', 'activeBookId')).value;
    const outCats = await db1.getAllFromIndex('categories', 'by_book_kind', [bookId, 'out']);

    await db1.put('transactions', {
      id: 'tx-1',
      bookId,
      kind: 'out',
      date: '2026-12-15',
      amount: 45000,
      catId: outCats[0].id,
      note: 'Cơm trưa',
      createdAt: 1000,
      updatedAt: 1000,
    });
    db1.close();

    const db2 = await openSothuDB({ name });
    const books = await db2.getAll('books');
    const cats = await db2.getAll('categories');
    const txs = await db2.getAll('transactions');

    expect(books).toHaveLength(1);
    expect(cats).toHaveLength(17);
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(45000);
    expect(txs[0].note).toBe('Cơm trưa');

    db2.close();
  });

  it('migration nâng cấp từ v1 lên v2 bảo toàn toàn bộ dữ liệu cũ', async () => {
    const name = uniqueDbName('sothu-migrate');
    const dbV1 = await openSothuDB({ name, version: 1, migrations: MIGRATIONS });
    const bookId = (await dbV1.get('meta', 'activeBookId')).value;
    const inCats = await dbV1.getAllFromIndex('categories', 'by_book_kind', [bookId, 'in']);
    const workCat = inCats.find((c) => c.name === 'work');

    await dbV1.put('transactions', {
      id: 'tx-keep-1',
      bookId,
      kind: 'in',
      date: '2026-12-15',
      amount: 1300000,
      catId: workCat.id,
      note: 'Chạy ca tối',
      createdAt: 2000,
      updatedAt: 2000,
    });
    dbV1.close();

    const migrationsV2 = {
      ...MIGRATIONS,
      2: {
        upgrade(upgradeDb) {
          if (!upgradeDb.objectStoreNames.contains('tags')) {
            upgradeDb.createObjectStore('tags', { keyPath: 'id' });
          }
        },
        async dataMigrate(db) {
          await db.put('meta', { key: 'migratedToV2', value: true });
        },
      },
    };

    const dbV2 = await openSothuDB({ name, version: 2, migrations: migrationsV2 });
    expect(dbV2.objectStoreNames.contains('tags')).toBe(true);
    expect((await dbV2.get('meta', 'schemaVersion')).value).toBe(2);
    expect((await dbV2.get('meta', 'migratedToV2')).value).toBe(true);

    // Dữ liệu v1 vẫn còn nguyên vẹn
    const keptTx = await dbV2.get('transactions', 'tx-keep-1');
    expect(keptTx).toBeDefined();
    expect(keptTx.amount).toBe(1300000);
    expect(keptTx.note).toBe('Chạy ca tối');
    expect(await dbV2.getAll('categories')).toHaveLength(17);

    dbV2.close();
  });

  it('CRUD giao dịch và gợi ý ghi chú hoạt động đúng', async () => {
    const bookId = await getActiveBookId();
    const outCats = await getCategories(bookId, 'out');
    const foodCat = outCats[0];

    const tx1 = await addTransaction({
      bookId,
      kind: 'out',
      date: '2026-12-15',
      amount: 35000,
      catId: foodCat.id,
      note: 'Bánh mì sáng',
    });
    expect(tx1.id).toBeTruthy();

    const updated = await updateTransaction(tx1.id, { amount: 40000, note: 'Phở sáng' });
    expect(updated.amount).toBe(40000);
    expect(updated.note).toBe('Phở sáng');

    const recent = await listRecentTransactions(bookId);
    expect(recent.some((t) => t.id === tx1.id && t.amount === 40000)).toBe(true);

    const suggestions = await getNoteSuggestions(bookId, 'out');
    expect(suggestions).toContain('Phở sáng');

    await deleteTransaction(tx1.id);
    const afterDelete = await listRecentTransactions(bookId);
    expect(afterDelete.some((t) => t.id === tx1.id)).toBe(false);
  });

  it('truy vấn giao dịch theo khoảng ngày [bookId, date] không lẫn sổ khác hay ngày ngoài kỳ', async () => {
    const bookId = await getActiveBookId();
    const outCats = await getCategories(bookId, 'out');
    const foodCat = outCats[0];

    const decTx = await addTransaction({
      bookId,
      kind: 'out',
      date: '2026-12-31',
      amount: 75000,
      catId: foodCat.id,
      note: 'Tất niên',
    });
    const janTx = await addTransaction({
      bookId,
      kind: 'out',
      date: '2027-01-01',
      amount: 90000,
      catId: foodCat.id,
      note: 'Đầu năm',
    });
    const otherBookTx = await addTransaction({
      bookId: 'other-book-id',
      kind: 'out',
      date: '2026-12-31',
      amount: 500000,
      catId: foodCat.id,
      note: 'Sổ khác',
    });

    const decRows = await getTransactionsByDateRange(bookId, '2026-12-01', '2026-12-31');
    expect(decRows.map((t) => t.id)).toContain(decTx.id);
    expect(decRows.map((t) => t.id)).not.toContain(janTx.id);
    expect(decRows.map((t) => t.id)).not.toContain(otherBookTx.id);

    const janRows = await getTransactionsByDateRange(bookId, '2027-01-01', '2027-01-31');
    expect(janRows.map((t) => t.id)).toContain(janTx.id);
    expect(janRows.map((t) => t.id)).not.toContain(decTx.id);

    await deleteTransaction(decTx.id);
    await deleteTransaction(janTx.id);
    await deleteTransaction(otherBookTx.id);
  });

  it('lưu và đọc setting firstDayOfWeek = 0 (Chủ nhật) không bị ghi đè về mặc định 1', async () => {
    await setSetting('firstDayOfWeek', 0);
    const settings = await getAllSettings();
    expect(settings.firstDayOfWeek).toBe(0);
    await setSetting('firstDayOfWeek', 1);
  });
});
