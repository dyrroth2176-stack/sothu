// Tính các ngày đến hạn cho chi phí cố định & thu nhập định kì (mục 4.8 đặc tả).
// Quy tắc AGENTS.md #7: Khoản định kỳ vào ngày 29–31 ở tháng ngắn hơn thì lùi về ngày cuối tháng.
import { addDays, daysInMonth, isValidDateKey, parseDateKey, shiftMonth, toDateKey } from './dates.js';

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Tạo chuỗi ngày YYYY-MM-DD cho (year, month, day), tự lùi về ngày cuối tháng nếu vượt quá.
 */
export function clampMonthDay(year, month, day) {
  const maxD = daysInMonth(year, month);
  const d = Math.max(1, Math.min(maxD, Math.trunc(Number(day) || 1)));
  return `${year}-${pad2(month)}-${pad2(d)}`;
}

/**
 * Sinh danh sách ngày đến hạn (YYYY-MM-DD) cho một mẫu định kỳ tính tới upToDateKey.
 * Không bao giờ trả về ngày <= lastGenerated (tránh sinh trùng).
 *
 * item: {
 *   rule: { freq: 'monthly'|'weekly'|'daily', day?: 1..31, weekdays?: number[], interval?: number },
 *   start: 'YYYY-MM-DD',
 *   end?: 'YYYY-MM-DD' | null,
 *   lastGenerated?: 'YYYY-MM-DD' | null,
 * }
 */
export function getDueOccurrences(item, upToDateKey) {
  if (!item || !item.rule || !isValidDateKey(item.start) || !isValidDateKey(upToDateKey)) {
    return [];
  }

  const limitDate = item.end && isValidDateKey(item.end) && item.end < upToDateKey
    ? item.end
    : upToDateKey;

  if (limitDate < item.start) return [];

  const minDate = item.lastGenerated && isValidDateKey(item.lastGenerated)
    ? addDays(item.lastGenerated, 1)
    : item.start;

  if (minDate > limitDate) return [];

  const freq = item.rule.freq || 'monthly';
  const interval = Math.max(1, Math.trunc(Number(item.rule.interval) || 1));
  const out = [];

  if (freq === 'monthly') {
    const startDt = parseDateKey(item.start);
    const targetDay = Math.max(1, Math.min(31, Math.trunc(Number(item.rule.day) || startDt.getDate())));
    let year = startDt.getFullYear();
    let month = startDt.getMonth() + 1;

    // Giới hạn vòng lặp an toàn (tối đa 600 kỳ = 50 năm)
    for (let guard = 0; guard < 600; guard++) {
      const candidate = clampMonthDay(year, month, targetDay);
      if (candidate > limitDate) break;
      if (candidate >= item.start && candidate >= minDate) {
        out.push(candidate);
      }
      const next = shiftMonth(year, month, interval);
      year = next.year;
      month = next.month;
    }
    return out;
  }

  if (freq === 'weekly') {
    const startDt = parseDateKey(item.start);
    const weekdays = Array.isArray(item.rule.weekdays) && item.rule.weekdays.length > 0
      ? new Set(item.rule.weekdays.map((w) => ((Number(w) % 7) + 7) % 7))
      : new Set([startDt.getDay()]);

    const startWeekAnchor = new Date(
      startDt.getFullYear(),
      startDt.getMonth(),
      startDt.getDate() - startDt.getDay(),
      12,
      0,
      0,
      0,
    );

    let cur = minDate < item.start ? item.start : minDate;
    for (let guard = 0; guard < 3660; guard++) {
      if (cur > limitDate) break;
      const curDt = parseDateKey(cur);
      const daysDiff = Math.round((curDt - startWeekAnchor) / 86400000);
      const weekIdx = Math.floor(daysDiff / 7);
      if (weekIdx >= 0 && weekIdx % interval === 0 && weekdays.has(curDt.getDay())) {
        out.push(cur);
      }
      cur = addDays(cur, 1);
    }
    return out;
  }

  if (freq === 'daily') {
    const startDt = parseDateKey(item.start);
    let cur = item.start;
    if (minDate > item.start) {
      const minDt = parseDateKey(minDate);
      const diff = Math.floor((minDt - startDt) / 86400000);
      const steps = Math.ceil(diff / interval);
      cur = toDateKey(new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + steps * interval, 12));
    }
    for (let guard = 0; guard < 3660; guard++) {
      if (cur > limitDate) break;
      if (cur >= minDate) out.push(cur);
      cur = addDays(cur, interval);
    }
    return out;
  }

  return out;
}
