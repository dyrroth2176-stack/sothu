// Sao lưu / khôi phục JSON và xuất CSV (có BOM UTF-8 cho Excel).
import {
  MIGRATIONS,
  SCHEMA_VERSION,
  STORE_NAMES,
  initDB,
  runDataMigrations,
} from './db.js';
import { formatDateDMY, toDateKey } from './dates.js';

export const UTF8_BOM = '\uFEFF';

/**
 * Xuất toàn bộ dữ liệu từ IndexedDB thành đối tượng JSON sao lưu.
 */
export async function exportBackupData(dbInstance) {
  const db = dbInstance || (await initDB());
  const stores = {};
  for (const name of STORE_NAMES) {
    stores[name] = await db.getAll(name);
  }
  const schemaMeta = stores.meta.find((m) => m.key === 'schemaVersion');
  return {
    app: 'sothu',
    schemaVersion: schemaMeta ? Number(schemaMeta.value) || SCHEMA_VERSION : SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    stores,
  };
}

/**
 * Phân tích và kiểm tra sơ bộ file sao lưu JSON trước khi khôi phục.
 */
export function parseBackupJson(jsonText) {
  let data;
  try {
    data = JSON.parse(String(jsonText || '').replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('File không phải JSON hợp lệ.');
  }
  if (!data || typeof data !== 'object' || !data.stores || typeof data.stores !== 'object') {
    throw new Error('File sao lưu không đúng định dạng Sổ Thu.');
  }
  const counts = {};
  for (const name of STORE_NAMES) {
    const arr = Array.isArray(data.stores[name]) ? data.stores[name] : [];
    counts[name] = arr.length;
  }
  return {
    schemaVersion: Number(data.schemaVersion) || 1,
    exportedAt: data.exportedAt || '',
    stores: data.stores,
    counts,
  };
}

/**
 * Khôi phục dữ liệu từ bản sao lưu (ghi đè toàn bộ store rồi chạy migration nếu bản cũ).
 */
export async function restoreBackupData(parsed, dbInstance, migrations = MIGRATIONS) {
  const db = dbInstance || (await initDB());
  const tx = db.transaction(STORE_NAMES, 'readwrite');
  for (const name of STORE_NAMES) {
    const store = tx.objectStore(name);
    await store.clear();
    const rows = Array.isArray(parsed.stores[name]) ? parsed.stores[name] : [];
    for (const row of rows) {
      await store.put(row);
    }
  }
  // Giữ schemaVersion của file backup để runDataMigrations chạy tiếp nếu cũ hơn SCHEMA_VERSION
  await tx.objectStore('meta').put({ key: 'schemaVersion', value: parsed.schemaVersion });
  await tx.done;

  await runDataMigrations(db, SCHEMA_VERSION, migrations);
}

/**
 * Sắp xếp khoá ổn định và tính hash SHA-256 cho toàn bộ dữ liệu (dùng kiểm thử sao lưu/khôi phục).
 */
function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      out[k] = canonicalize(value[k]);
    }
    return out;
  }
  return value;
}

export async function computeStableDataHash(backupObj) {
  const normalized = {};
  for (const name of STORE_NAMES) {
    const rows = Array.isArray(backupObj.stores?.[name]) ? backupObj.stores[name] : [];
    const keyField = name === 'meta' || name === 'settings' ? 'key' : 'id';
    normalized[name] = [...rows]
      .sort((a, b) => String(a[keyField] ?? '').localeCompare(String(b[keyField] ?? '')))
      .map(canonicalize);
  }
  const bytes = new TextEncoder().encode(JSON.stringify(normalized));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function makeBackupFilename(now = new Date()) {
  const compact = toDateKey(now).replace(/-/g, '');
  return `sothu-backup-${compact}.json`;
}

function csvEscape(val) {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Tạo chuỗi CSV (có BOM UTF-8 ở đầu để Excel mở đúng tiếng Việt).
 */
export function buildTransactionsCsv(transactions, categoriesById) {
  const header = ['Ngày', 'Loại', 'Danh mục', 'Số tiền (₫)', 'Ghi chú'];
  const lines = [header.map(csvEscape).join(',')];

  const sorted = [...transactions].sort((a, b) =>
    a.date === b.date ? (a.createdAt ?? 0) - (b.createdAt ?? 0) : a.date < b.date ? -1 : 1,
  );

  for (const tx of sorted) {
    const cat = categoriesById instanceof Map ? categoriesById.get(tx.catId) : categoriesById?.[tx.catId];
    const row = [
      formatDateDMY(tx.date),
      tx.kind === 'in' ? 'Thu nhập' : 'Chi tiêu',
      cat ? cat.name : 'Khác',
      tx.kind === 'in' ? tx.amount : -tx.amount,
      tx.note || '',
    ];
    lines.push(row.map(csvEscape).join(','));
  }

  return UTF8_BOM + lines.join('\r\n');
}

export function triggerFileDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
