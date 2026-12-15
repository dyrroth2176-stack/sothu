// Lưu trữ dữ liệu bằng IndexedDB qua thư viện idb, có schemaVersion + migration.
import { openDB } from 'idb';
import { S } from './strings.js';
import { isValidDateKey } from './dates.js';
import { getDueOccurrences } from './recurrence.js';

export const DB_NAME = 'sothu';
export const SCHEMA_VERSION = 2;

export const STORE_NAMES = [
  'meta',
  'books',
  'categories',
  'transactions',
  'budgets',
  'recurring',
  'tasks',
  'funds',
  'settings',
];

// Danh mục mặc định đúng thứ tự mục 4.5 đặc tả (thu nhập: "work" đứng đầu).
const OUT_CATEGORY_META = [
  { icon: 'food', color: '#ff8c32' },
  { icon: 'cart', color: '#f5c242' },
  { icon: 'shirt', color: '#ec6ea8' },
  { icon: 'sparkle', color: '#d96bff' },
  { icon: 'users', color: '#4cc9f0' },
  { icon: 'heartPulse', color: '#ff5c6c' },
  { icon: 'book', color: '#5e8bff' },
  { icon: 'bolt', color: '#ffd166' },
  { icon: 'motorbike', color: '#38d39f' },
  { icon: 'phone', color: '#7c83fd' },
  { icon: 'home', color: '#ff7a59' },
];

const IN_CATEGORY_META = [
  { icon: 'briefcase', color: '#4da3ff', systemKey: 'work' },
  { icon: 'gift', color: '#38d39f' },
  { icon: 'trophy', color: '#ffd166' },
  { icon: 'coins', color: '#a78bfa' },
  { icon: 'trendUp', color: '#34d399' },
  { icon: 'wallet', color: '#60a5fa' },
];

export const DEFAULT_SETTINGS = {
  theme: 'monotone-black',
  firstDayOfWeek: 1, // Thứ hai
  calendarAmount: 'both',
  dayCutoff: '05:00',
  dailyGoal: 300000,
  dailyGoalMode: 'work',
  monthStartDay: 1,
  yearStartMonth: 1,
  defaultInputKind: 'out',
  continuousEntry: true,
  useCalculatorKeyboard: true,
  categoryOrder: 'custom',
  startupTab: 'nhap',
  currencySeparator: '.',
  initialBalance: 0,
  showInitialBalanceOnReport: true,
  budgetIncludeUnset: true,
  dailyReminderEnabled: false,
  dailyReminderTime: '21:00',
  pinHash: '',
  taskLabels: ['gym', 'học', 'nộp báo cáo', 'ứng tuyển', 'khác'],
  quickWorkPresets: [50000, 100000],
};

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Dự phòng hiếm khi môi trường cũ không có randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildDefaultCategories(bookId) {
  const outCats = S.defaultCategories.out.map((name, order) => ({
    id: makeId(),
    bookId,
    kind: 'out',
    name,
    icon: OUT_CATEGORY_META[order].icon,
    color: OUT_CATEGORY_META[order].color,
    order,
    archived: false,
  }));

  const inCats = S.defaultCategories.in.map((name, order) => ({
    id: makeId(),
    bookId,
    kind: 'in',
    name,
    icon: IN_CATEGORY_META[order].icon,
    color: IN_CATEGORY_META[order].color,
    ...(IN_CATEGORY_META[order].systemKey ? { systemKey: IN_CATEGORY_META[order].systemKey } : {}),
    order,
    archived: false,
  }));

  return [...outCats, ...inCats];
}

/**
 * Mỗi phiên bản schema có một hàm upgrade(db, tx) và (tuỳ chọn) dataMigrate(db).
 * Không bao giờ xóa store hay dữ liệu cũ của người dùng.
 */
export const MIGRATIONS = {
  1: {
    upgrade(db) {
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('books')) {
        db.createObjectStore('books', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('categories')) {
        const s = db.createObjectStore('categories', { keyPath: 'id' });
        s.createIndex('by_book', 'bookId');
        s.createIndex('by_book_kind', ['bookId', 'kind']);
      }
      if (!db.objectStoreNames.contains('transactions')) {
        const s = db.createObjectStore('transactions', { keyPath: 'id' });
        s.createIndex('by_book', 'bookId');
        s.createIndex('by_book_date', ['bookId', 'date']);
        s.createIndex('by_book_cat', ['bookId', 'catId']);
        s.createIndex('by_date', 'date');
      }
      if (!db.objectStoreNames.contains('budgets')) {
        const s = db.createObjectStore('budgets', { keyPath: 'id' });
        s.createIndex('by_book_month', ['bookId', 'month']);
      }
      if (!db.objectStoreNames.contains('recurring')) {
        const s = db.createObjectStore('recurring', { keyPath: 'id' });
        s.createIndex('by_book', 'bookId');
      }
      if (!db.objectStoreNames.contains('tasks')) {
        // Việc dùng chung cho mọi sổ (không có bookId — AGENTS.md mục 9)
        const s = db.createObjectStore('tasks', { keyPath: 'id' });
        s.createIndex('by_date', 'date');
      }
      if (!db.objectStoreNames.contains('funds')) {
        const s = db.createObjectStore('funds', { keyPath: 'id' });
        s.createIndex('by_book', 'bookId');
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    },
  },
  2: {
    // Mốc 7: bổ sung danh mục chi "Tiết kiệm" cho mọi sổ chưa có để liên kết nạp quỹ (fundId).
    async dataMigrate(db) {
      const books = await db.getAll('books');
      const allCats = await db.getAll('categories');
      const tx = db.transaction('categories', 'readwrite');
      for (const book of books) {
        const bookOutCats = allCats.filter((c) => c.bookId === book.id && c.kind === 'out');
        const hasSavings = bookOutCats.some(
          (c) => c.systemKey === 'savings' || c.name === S.goals.savingsCatName,
        );
        if (!hasSavings) {
          const maxOrder = bookOutCats.reduce((m, c) => Math.max(m, c.order ?? 0), -1);
          await tx.store.put({
            id: makeId(),
            bookId: book.id,
            kind: 'out',
            name: S.goals.savingsCatName,
            icon: 'piggy',
            color: '#38d39f',
            systemKey: 'savings',
            order: maxOrder + 1,
            archived: false,
          });
        }
      }
      await tx.done;
    },
  },
};

/**
 * Chạy các bước migration dữ liệu từ schemaVersion cũ lên targetVersion (không mất dữ liệu cũ).
 */
export async function runDataMigrations(db, targetVersion = SCHEMA_VERSION, migrations = MIGRATIONS) {
  const currentMeta = await db.get('meta', 'schemaVersion');
  const currentVersion = currentMeta ? Number(currentMeta.value) || 0 : 0;

  for (let v = currentVersion + 1; v <= targetVersion; v++) {
    const step = migrations[v];
    if (step && typeof step.dataMigrate === 'function') {
      await step.dataMigrate(db);
    }
  }

  if (currentVersion < targetVersion) {
    await db.put('meta', { key: 'schemaVersion', value: targetVersion });
  }
}

async function seedDefaultsIfNeeded(db) {
  const books = await db.getAll('books');
  let activeBookId = (await db.get('meta', 'activeBookId'))?.value;

  if (books.length === 0) {
    const book = {
      id: makeId(),
      name: S.defaultBookName,
      createdAt: Date.now(),
      order: 0,
    };
    const defaultCats = buildDefaultCategories(book.id);
    const tx = db.transaction(['books', 'categories', 'meta'], 'readwrite');
    await tx.objectStore('books').put(book);
    const catStore = tx.objectStore('categories');
    for (const cat of defaultCats) {
      await catStore.put(cat);
    }
    await tx.objectStore('meta').put({ key: 'activeBookId', value: book.id });
    await tx.done;
    activeBookId = book.id;
  } else if (!activeBookId || !books.some((b) => b.id === activeBookId)) {
    books.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    activeBookId = books[0].id;
    await db.put('meta', { key: 'activeBookId', value: activeBookId });
  }

  // Bổ sung các khoá cài đặt mặc định còn thiếu (không ghi đè lựa chọn của người dùng).
  const existingSettings = await db.getAll('settings');
  const existingKeys = new Set(existingSettings.map((s) => s.key));
  const missing = Object.entries(DEFAULT_SETTINGS).filter(([k]) => !existingKeys.has(k));
  if (missing.length > 0) {
    const tx = db.transaction('settings', 'readwrite');
    for (const [key, value] of missing) {
      await tx.store.put({ key, value });
    }
    await tx.done;
  }
}

/**
 * Mở DB (hỗ trợ truyền tên/phiên bản/migrations riêng khi viết test).
 */
export async function openSothuDB({
  name = DB_NAME,
  version = SCHEMA_VERSION,
  migrations = MIGRATIONS,
} = {}) {
  const db = await openDB(name, version, {
    upgrade(upgradeDb, oldVersion, newVersion, transaction) {
      for (let v = oldVersion + 1; v <= newVersion; v++) {
        const step = migrations[v];
        if (step && typeof step.upgrade === 'function') {
          step.upgrade(upgradeDb, transaction, oldVersion, newVersion);
        }
      }
    },
  });

  await seedDefaultsIfNeeded(db);
  await runDataMigrations(db, version, migrations);
  return db;
}

let dbPromise = null;

export function initDB() {
  if (!dbPromise) {
    dbPromise = openSothuDB().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function closeDB() {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

export async function getMeta(key) {
  const db = await initDB();
  const row = await db.get('meta', key);
  return row ? row.value : undefined;
}

export async function getActiveBookId() {
  const db = await initDB();
  const row = await db.get('meta', 'activeBookId');
  return row?.value;
}

export async function setActiveBookId(bookId) {
  const db = await initDB();
  const book = await db.get('books', bookId);
  if (!book) throw new Error(`Không tìm thấy sổ: ${bookId}`);
  await db.put('meta', { key: 'activeBookId', value: bookId });
}

export async function listBooks() {
  const db = await initDB();
  const rows = await db.getAll('books');
  return rows.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

export async function createBook(name) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Tên sổ không được để trống.');
  const db = await initDB();
  const existing = await listBooks();
  const maxOrder = existing.reduce((m, b) => Math.max(m, b.order ?? 0), -1);
  const book = {
    id: makeId(),
    name: clean,
    createdAt: Date.now(),
    order: maxOrder + 1,
  };
  const defaultCats = buildDefaultCategories(book.id);
  const tx = db.transaction(['books', 'categories'], 'readwrite');
  await tx.objectStore('books').put(book);
  const catStore = tx.objectStore('categories');
  for (const c of defaultCats) await catStore.put(c);
  await tx.done;
  return book;
}

export async function renameBook(bookId, name) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Tên sổ không được để trống.');
  const db = await initDB();
  const book = await db.get('books', bookId);
  if (!book) throw new Error(`Không tìm thấy sổ: ${bookId}`);
  const next = { ...book, name: clean };
  await db.put('books', next);
  return next;
}

export async function deleteBook(bookId) {
  const db = await initDB();
  const books = await listBooks();
  if (books.length <= 1) throw new Error('Không thể xóa sổ cuối cùng.');
  const remaining = books.filter((b) => b.id !== bookId);
  const tx = db.transaction(
    ['books', 'categories', 'transactions', 'budgets', 'recurring', 'funds', 'meta'],
    'readwrite',
  );

  for (const storeName of ['categories', 'transactions', 'recurring', 'funds']) {
    const rows = await tx.objectStore(storeName).index('by_book').getAll(bookId);
    for (const r of rows) await tx.objectStore(storeName).delete(r.id);
  }
  const allBudgets = await tx.objectStore('budgets').getAll();
  for (const b of allBudgets) {
    if (b.bookId === bookId) await tx.objectStore('budgets').delete(b.id);
  }

  await tx.objectStore('books').delete(bookId);
  const active = (await tx.objectStore('meta').get('activeBookId'))?.value;
  if (active === bookId) {
    await tx.objectStore('meta').put({ key: 'activeBookId', value: remaining[0].id });
  }
  await tx.done;
}

export async function getCategoryUsageCounts(bookId) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const rows = await db.getAllFromIndex('transactions', 'by_book', activeBook);
  const counts = new Map();
  for (const r of rows) {
    counts.set(r.catId, (counts.get(r.catId) || 0) + 1);
  }
  return counts;
}

export async function listRecurring(bookId) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const rows = await db.getAllFromIndex('recurring', 'by_book', activeBook);
  return rows.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function saveRecurring(item) {
  const db = await initDB();
  const activeBook = item.bookId || (await getActiveBookId());
  if (!isValidDateKey(item.start)) throw new Error('Ngày bắt đầu không hợp lệ.');
  if (item.end && !isValidDateKey(item.end)) throw new Error('Ngày kết thúc không hợp lệ.');
  if (!Number.isInteger(item.amount) || item.amount <= 0) throw new Error('Số tiền không hợp lệ.');

  const record = {
    id: item.id || makeId(),
    bookId: activeBook,
    name: String(item.name || '').trim(),
    kind: item.kind === 'in' ? 'in' : 'out',
    amount: item.amount,
    catId: item.catId,
    note: String(item.note || '').trim(),
    rule: item.rule,
    start: item.start,
    end: item.end || null,
    lastGenerated: item.lastGenerated || null,
    createdAt: item.createdAt || Date.now(),
  };
  await db.put('recurring', record);
  return record;
}

export async function deleteRecurring(id) {
  const db = await initDB();
  await db.delete('recurring', id);
}

export async function listTransactionsByRecurring(bookId, recurringId) {
  const all = await listAllTransactionsByBook(bookId);
  return all.filter((t) => t.recurringId === recurringId);
}

/**
 * Tự động sinh các khoản định kỳ đến hạn cho tất cả các sổ (hoặc 1 sổ), ghi nhớ lastGenerated để không trùng.
 */
export async function processRecurringTransactions(upToDateKey, bookId = null) {
  const db = await initDB();
  const items = bookId
    ? await db.getAllFromIndex('recurring', 'by_book', bookId)
    : await db.getAll('recurring');

  let createdCount = 0;
  for (const item of items) {
    const dueDates = getDueOccurrences(item, upToDateKey);
    if (dueDates.length === 0) continue;

    const tx = db.transaction(['transactions', 'recurring'], 'readwrite');
    const txStore = tx.objectStore('transactions');
    const now = Date.now();
    for (const dateKey of dueDates) {
      await txStore.put({
        id: makeId(),
        bookId: item.bookId,
        kind: item.kind,
        date: dateKey,
        amount: item.amount,
        catId: item.catId,
        note: item.note || item.name || '',
        createdAt: now,
        updatedAt: now,
        recurringId: item.id,
      });
      createdCount += 1;
    }
    const lastDate = dueDates[dueDates.length - 1];
    await tx.objectStore('recurring').put({ ...item, lastGenerated: lastDate });
    await tx.done;
  }
  return createdCount;
}

export async function listTasks() {
  const db = await initDB();
  const rows = await db.getAll('tasks');
  return rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return (a.time || '').localeCompare(b.time || '');
  });
}

export async function getTask(id) {
  const db = await initDB();
  return db.get('tasks', id);
}

export async function saveTask(task) {
  const title = String(task.title || '').trim();
  if (!title) throw new Error('Tiêu đề công việc không được để trống.');
  if (!isValidDateKey(task.date)) throw new Error('Ngày công việc không hợp lệ.');

  const db = await initDB();
  const existing = task.id ? await db.get('tasks', task.id) : null;
  const now = Date.now();
  const record = {
    id: existing?.id || task.id || makeId(),
    title,
    notes: String(task.notes || '').trim(),
    date: task.date,
    time: task.allDay ? '' : String(task.time || '').trim(),
    durationMin: task.allDay ? null : (Number(task.durationMin) || 60),
    allDay: Boolean(task.allDay),
    labels: Array.isArray(task.labels) ? [...new Set(task.labels.filter(Boolean))] : [],
    priority: ['low', 'normal', 'high'].includes(task.priority) ? task.priority : 'normal',
    repeat: task.repeat && task.repeat.freq && task.repeat.freq !== 'none' ? task.repeat : null,
    remindBefore: Array.isArray(task.remindBefore)
      ? [...new Set(task.remindBefore.map(Number).filter((n) => Number.isFinite(n) && n >= 0))]
      : [],
    doneDates: Array.isArray(task.doneDates)
      ? [...new Set(task.doneDates)]
      : existing?.doneDates || [],
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  await db.put('tasks', record);
  return record;
}

export async function toggleTaskDoneDate(id, dateKey) {
  const db = await initDB();
  const task = await db.get('tasks', id);
  if (!task) throw new Error(`Không tìm thấy việc: ${id}`);
  const set = new Set(Array.isArray(task.doneDates) ? task.doneDates : []);
  if (set.has(dateKey)) set.delete(dateKey);
  else set.add(dateKey);
  const next = { ...task, doneDates: [...set].sort(), updatedAt: Date.now() };
  await db.put('tasks', next);
  return next;
}

export async function deleteTask(id) {
  const db = await initDB();
  await db.delete('tasks', id);
}

export async function ensureSavingsCategory(bookId) {
  const activeBook = bookId || (await getActiveBookId());
  const outCats = await getCategories(activeBook, 'out');
  const existing = outCats.find(
    (c) => c.systemKey === 'savings' || c.name === S.goals.savingsCatName,
  );
  if (existing) return existing;
  const db = await initDB();
  const maxOrder = outCats.reduce((m, c) => Math.max(m, c.order ?? 0), -1);
  const created = {
    id: makeId(),
    bookId: activeBook,
    kind: 'out',
    name: S.goals.savingsCatName,
    icon: 'piggy',
    color: '#38d39f',
    systemKey: 'savings',
    order: maxOrder + 1,
    archived: false,
  };
  await db.put('categories', created);
  return created;
}

export async function listFunds(bookId) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const rows = await db.getAllFromIndex('funds', 'by_book', activeBook);
  return rows.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

export async function saveFund({ id, bookId, name, target, deadline = null }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Tên quỹ không được để trống.');
  if (!Number.isInteger(target) || target <= 0) throw new Error('Số tiền mục tiêu phải lớn hơn 0.');
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const existing = id ? await db.get('funds', id) : null;
  const record = {
    id: existing?.id || id || makeId(),
    bookId: activeBook,
    name: cleanName,
    target,
    deadline: deadline && isValidDateKey(deadline) ? deadline : null,
    contributions: existing?.contributions || [],
    createdAt: existing?.createdAt || Date.now(),
  };
  await db.put('funds', record);
  return record;
}

export async function deleteFund(id) {
  const db = await initDB();
  await db.delete('funds', id);
}

/**
 * Nạp quỹ riêng = tạo 1 khoản chi danh mục "Tiết kiệm" gắn fundId + ghi nhận vào fund.contributions.
 */
export async function contributeToFund({ bookId, fundId, amount, date, note = '' }) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('Số tiền nạp phải lớn hơn 0.');
  if (!isValidDateKey(date)) throw new Error('Ngày nạp quỹ không hợp lệ.');

  const activeBook = bookId || (await getActiveBookId());
  const savingsCat = await ensureSavingsCategory(activeBook);
  const db = await initDB();
  const fund = await db.get('funds', fundId);
  if (!fund) throw new Error('Không tìm thấy quỹ.');

  const now = Date.now();
  const txRecord = {
    id: makeId(),
    bookId: activeBook,
    kind: 'out',
    date,
    amount,
    catId: savingsCat.id,
    note: String(note || fund.name).trim(),
    fundId: fund.id,
    createdAt: now,
    updatedAt: now,
  };
  const updatedFund = {
    ...fund,
    contributions: [...(fund.contributions || []), { date, amount, note: txRecord.note, txId: txRecord.id }],
  };

  const tx = db.transaction(['transactions', 'funds'], 'readwrite');
  await tx.objectStore('transactions').put(txRecord);
  await tx.objectStore('funds').put(updatedFund);
  await tx.done;

  return { fund: updatedFund, transaction: txRecord };
}

/**
 * Xóa toàn bộ dữ liệu và khởi tạo lại sổ mặc định sạch.
 */
export async function clearAllData() {
  const db = await initDB();
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  for (const name of STORE_NAMES) {
    await tx.objectStore(name).clear();
  }
  await tx.done;
  await seedDefaultsIfNeeded(db);
  await runDataMigrations(db, SCHEMA_VERSION, MIGRATIONS);
}

export async function getAllSettings() {
  const db = await initDB();
  const rows = await db.getAll('settings');
  const map = { ...DEFAULT_SETTINGS };
  for (const row of rows) map[row.key] = row.value;
  return map;
}

export async function getSetting(key, fallback = DEFAULT_SETTINGS[key]) {
  const db = await initDB();
  const row = await db.get('settings', key);
  return row !== undefined ? row.value : fallback;
}

export async function setSetting(key, value) {
  const db = await initDB();
  await db.put('settings', { key, value });
}

export async function getCategories(bookId, kind) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const rows = kind
    ? await db.getAllFromIndex('categories', 'by_book_kind', [activeBook, kind])
    : await db.getAllFromIndex('categories', 'by_book', activeBook);
  return rows
    .filter((c) => !c.archived)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export async function addCategory({ bookId, kind, name, icon = 'tag', color = '#ff8c32' }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error(S.categoryMgr.nameRequired);
  if (kind !== 'out' && kind !== 'in') throw new Error(`Loại danh mục không hợp lệ: ${kind}`);
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const existing = await getCategories(activeBook, kind);
  const maxOrder = existing.reduce((m, c) => Math.max(m, c.order ?? 0), -1);
  const cat = {
    id: makeId(),
    bookId: activeBook,
    kind,
    name: cleanName,
    icon,
    color,
    order: maxOrder + 1,
    archived: false,
  };
  await db.put('categories', cat);
  return cat;
}

export async function updateCategory(id, patch) {
  const db = await initDB();
  const existing = await db.get('categories', id);
  if (!existing) throw new Error(`Không tìm thấy danh mục: ${id}`);
  const cleanName = patch.name !== undefined ? String(patch.name).trim() : existing.name;
  if (!cleanName) throw new Error(S.categoryMgr.nameRequired);
  const next = {
    ...existing,
    name: cleanName,
    icon: patch.icon ?? existing.icon,
    color: patch.color ?? existing.color,
  };
  await db.put('categories', next);
  return next;
}

export async function reorderCategories(orderedIds) {
  const db = await initDB();
  const tx = db.transaction('categories', 'readwrite');
  for (let i = 0; i < orderedIds.length; i++) {
    const row = await tx.store.get(orderedIds[i]);
    if (row) {
      row.order = i;
      await tx.store.put(row);
    }
  }
  await tx.done;
}

export async function countTransactionsByCategory(bookId, catId) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const rows = await db.getAllFromIndex('transactions', 'by_book_cat', [activeBook, catId]);
  return rows.length;
}

export async function deleteCategory(catId, { bookId, reassignToCatId } = {}) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const tx = db.transaction(['transactions', 'categories', 'budgets'], 'readwrite');
  const linked = await tx.objectStore('transactions').index('by_book_cat').getAll([activeBook, catId]);

  if (linked.length > 0) {
    if (!reassignToCatId || reassignToCatId === catId) {
      throw new Error('Cần chọn danh mục chuyển khoản trước khi xóa.');
    }
    const now = Date.now();
    for (const item of linked) {
      await tx.objectStore('transactions').put({ ...item, catId: reassignToCatId, updatedAt: now });
    }
  }

  await tx.objectStore('categories').delete(catId);
  await tx.done;
}

const BUDGET_MARKER_CAT = '__configured__';

/**
 * Lấy ngân sách theo tháng YYYY-MM; nếu tháng chưa đặt thì kế thừa tháng gần nhất trước đó.
 */
export async function getBudgetsForMonth(bookId, ym) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const direct = await db.getAllFromIndex('budgets', 'by_book_month', [activeBook, ym]);

  function toMap(rows) {
    let total = null;
    const byCat = {};
    for (const r of rows) {
      if (r.catId === BUDGET_MARKER_CAT) continue;
      if (r.catId === 'total') {
        total = r.amount > 0 ? r.amount : null;
      } else if (r.amount > 0) {
        byCat[r.catId] = r.amount;
      }
    }
    return { total, byCat };
  }

  if (direct.length > 0) {
    return { ...toMap(direct), inheritedFrom: null };
  }

  // Tìm tháng gần nhất trước ym có ngân sách của sổ này
  const range = IDBKeyRange.bound([activeBook, '0000-00'], [activeBook, ym], false, true);
  const earlier = await db.getAllFromIndex('budgets', 'by_book_month', range);
  if (earlier.length === 0) {
    return { total: null, byCat: {}, inheritedFrom: null };
  }
  let latestMonth = '';
  for (const r of earlier) {
    if (r.month > latestMonth) latestMonth = r.month;
  }
  const latestRows = earlier.filter((r) => r.month === latestMonth);
  return { ...toMap(latestRows), inheritedFrom: latestMonth };
}

/**
 * Lưu ngân sách của một tháng YYYY-MM (thay thế hoàn toàn cấu hình tháng đó).
 */
export async function saveBudgetsForMonth(bookId, ym, { total = null, byCat = {} }) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const tx = db.transaction('budgets', 'readwrite');
  const existing = await tx.store.index('by_book_month').getAll([activeBook, ym]);
  for (const row of existing) {
    await tx.store.delete(row.id);
  }

  // Ghi bản ghi đánh dấu tháng đã cấu hình (kể cả khi xóa sạch ngân sách tháng này)
  await tx.store.put({
    id: `${activeBook}:${ym}:${BUDGET_MARKER_CAT}`,
    bookId: activeBook,
    month: ym,
    catId: BUDGET_MARKER_CAT,
    amount: 0,
  });

  if (Number.isInteger(total) && total > 0) {
    await tx.store.put({
      id: `${activeBook}:${ym}:total`,
      bookId: activeBook,
      month: ym,
      catId: 'total',
      amount: total,
    });
  }

  for (const [catId, amount] of Object.entries(byCat)) {
    if (Number.isInteger(amount) && amount > 0) {
      await tx.store.put({
        id: `${activeBook}:${ym}:${catId}`,
        bookId: activeBook,
        month: ym,
        catId,
        amount,
      });
    }
  }

  await tx.done;
}

function validateTxPayload({ kind, date, amount, catId }) {
  if (kind !== 'out' && kind !== 'in') {
    throw new Error(`Loại giao dịch không hợp lệ: ${kind}`);
  }
  if (!isValidDateKey(date)) {
    throw new Error(`Ngày giao dịch không hợp lệ: ${date}`);
  }
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error(`Số tiền phải là số nguyên dương: ${amount}`);
  }
  if (!catId || typeof catId !== 'string') {
    throw new Error('Thiếu danh mục giao dịch.');
  }
}

export async function addTransaction({ bookId, kind, date, amount, catId, note = '', recurringId, fundId }) {
  validateTxPayload({ kind, date, amount, catId });
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const now = Date.now();
  const txRecord = {
    id: makeId(),
    bookId: activeBook,
    kind,
    date,
    amount,
    catId,
    note: String(note || '').trim(),
    createdAt: now,
    updatedAt: now,
    ...(recurringId ? { recurringId } : {}),
    ...(fundId ? { fundId } : {}),
  };
  await db.put('transactions', txRecord);
  return txRecord;
}

export async function updateTransaction(id, patch) {
  const db = await initDB();
  const existing = await db.get('transactions', id);
  if (!existing) throw new Error(`Không tìm thấy giao dịch: ${id}`);

  const next = {
    ...existing,
    kind: patch.kind ?? existing.kind,
    date: patch.date ?? existing.date,
    amount: patch.amount ?? existing.amount,
    catId: patch.catId ?? existing.catId,
    note: patch.note !== undefined ? String(patch.note).trim() : existing.note,
    updatedAt: Date.now(),
  };
  validateTxPayload(next);
  await db.put('transactions', next);
  return next;
}

export async function deleteTransaction(id) {
  const db = await initDB();
  await db.delete('transactions', id);
}

export async function getTransaction(id) {
  const db = await initDB();
  return db.get('transactions', id);
}

export async function getInitialBalance(bookId) {
  const activeBook = bookId || (await getActiveBookId());
  const bookVal = await getSetting(`initialBalance:${activeBook}`, undefined);
  if (typeof bookVal === 'number' && Number.isFinite(bookVal)) return Math.trunc(bookVal);
  const globalVal = await getSetting('initialBalance', 0);
  return typeof globalVal === 'number' && Number.isFinite(globalVal) ? Math.trunc(globalVal) : 0;
}

export async function setInitialBalance(bookId, amount) {
  const activeBook = bookId || (await getActiveBookId());
  const val = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  await setSetting(`initialBalance:${activeBook}`, val);
}

/**
 * Lấy toàn bộ giao dịch của sổ đang chọn (dùng cho Báo cáo toàn kì / tính số dư luỹ kế).
 */
export async function listAllTransactionsByBook(bookId) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const rows = await db.getAllFromIndex('transactions', 'by_book', activeBook);
  rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.createdAt ?? 0) - (a.createdAt ?? 0);
  });
  return rows;
}

/**
 * Lấy giao dịch của sổ đang chọn trong khoảng ngày [startDate, endDate]
 * bằng index ghép [bookId, date] (không đọc toàn bộ DB).
 */
export async function getTransactionsByDateRange(bookId, startDate, endDate) {
  if (!isValidDateKey(startDate) || !isValidDateKey(endDate)) {
    throw new Error(`Khoảng ngày không hợp lệ: ${startDate}..${endDate}`);
  }
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const range = IDBKeyRange.bound([activeBook, startDate], [activeBook, endDate]);
  const rows = await db.getAllFromIndex('transactions', 'by_book_date', range);
  rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.createdAt ?? 0) - (a.createdAt ?? 0);
  });
  return rows;
}

/**
 * Lấy danh sách các khoản gần đây của sổ đang chọn (mới nhất theo ngày, rồi theo thời điểm tạo).
 */
export async function listRecentTransactions(bookId, limit = 20) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const all = await db.getAllFromIndex('transactions', 'by_book', activeBook);
  all.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.createdAt ?? 0) - (a.createdAt ?? 0);
  });
  return limit > 0 ? all.slice(0, limit) : all;
}

/**
 * Gợi ý ghi chú từ lịch sử giao dịch (ưu tiên mới dùng và dùng nhiều).
 */
export async function getNoteSuggestions(bookId, kind, limit = 12) {
  const db = await initDB();
  const activeBook = bookId || (await getActiveBookId());
  const all = await db.getAllFromIndex('transactions', 'by_book', activeBook);
  const stats = new Map();

  for (const tx of all) {
    if (kind && tx.kind !== kind) continue;
    const note = (tx.note || '').trim();
    if (!note) continue;
    const prev = stats.get(note);
    if (!prev) {
      stats.set(note, { note, count: 1, lastUsed: tx.updatedAt || tx.createdAt || 0 });
    } else {
      prev.count += 1;
      prev.lastUsed = Math.max(prev.lastUsed, tx.updatedAt || tx.createdAt || 0);
    }
  }

  return [...stats.values()]
    .sort((a, b) => b.lastUsed - a.lastUsed || b.count - a.count)
    .slice(0, limit)
    .map((item) => item.note);
}
