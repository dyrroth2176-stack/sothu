// Nơi duy nhất xử lý và định dạng ngày (luôn theo giờ địa phương, KHÔNG dùng toISOString).
import { S } from './strings.js';

function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Chuyển Date local thành chuỗi YYYY-MM-DD (không dùng toISOString).
 */
export function toDateKey(date) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/**
 * Phân tích chuỗi YYYY-MM-DD thành Date local (12:00 để tránh lỗi chuyển giờ).
 * Trả về null nếu ngày không hợp lệ (vd: 2026-02-30).
 */
export function parseDateKey(dateKey) {
  if (typeof dateKey !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return null;
  }
  return dt;
}

export function isValidDateKey(dateKey) {
  return parseDateKey(dateKey) !== null;
}

/**
 * Phân tích giờ chốt ngày (vd: "05:00" hoặc số giờ 5) -> tổng phút trong ngày.
 */
export function parseCutoffMinutes(dayCutoff = '05:00') {
  if (typeof dayCutoff === 'number' && Number.isFinite(dayCutoff)) {
    const h = Math.max(0, Math.min(23, Math.trunc(dayCutoff)));
    return h * 60;
  }
  if (typeof dayCutoff === 'string') {
    const m = /^(\d{1,2}):(\d{2})$/.exec(dayCutoff.trim());
    if (m) {
      const h = Number(m[1]);
      const min = Number(m[2]);
      if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return h * 60 + min;
    }
  }
  return 5 * 60; // mặc định 05:00
}

/**
 * Lấy ngày mặc định khi nhập giao dịch, áp dụng giờ chốt ngày.
 * Ví dụ giờ chốt 05:00: nhập lúc 02:00 sáng vẫn thuộc ngày hôm trước.
 */
export function getDefaultDate(now = new Date(), dayCutoff = '05:00') {
  const cutoffMin = parseCutoffMinutes(dayCutoff);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  if (nowMin < cutoffMin) {
    base.setDate(base.getDate() - 1);
  }
  return toDateKey(base);
}

/**
 * Cộng/trừ số ngày từ chuỗi YYYY-MM-DD.
 */
export function addDays(dateKey, delta) {
  const dt = parseDateKey(dateKey);
  if (!dt) throw new Error(`Ngày không hợp lệ: ${dateKey}`);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

/**
 * Trả về chỉ số thứ trong tuần (0 = Chủ nhật .. 6 = Thứ 7).
 */
export function getWeekdayIndex(dateKey) {
  const dt = parseDateKey(dateKey);
  if (!dt) return -1;
  return dt.getDay();
}

/**
 * Trả về tên thứ tiếng Việt: "Chủ nhật", "Thứ 2", ..., "Thứ 7".
 */
export function getWeekdayLabel(dateKey) {
  const idx = getWeekdayIndex(dateKey);
  return idx >= 0 ? S.weekdays[idx] : '';
}

/**
 * Định dạng YYYY-MM-DD -> "dd/mm/yyyy".
 */
export function formatDateDMY(dateKey) {
  const dt = parseDateKey(dateKey);
  if (!dt) return '';
  return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
}

/**
 * Định dạng YYYY-MM-DD -> "15/12/2026 (Thứ 3)".
 */
export function formatDateWithWeekday(dateKey) {
  const dmy = formatDateDMY(dateKey);
  if (!dmy) return '';
  return `${dmy} (${getWeekdayLabel(dateKey)})`;
}

/**
 * Định dạng gọn YYYY-MM-DD -> "01/12".
 */
export function formatShortDM(dateKey) {
  const dt = parseDateKey(dateKey);
  if (!dt) return '';
  return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}`;
}

/**
 * Định dạng nhãn kỳ tháng cho thanh Lịch: "12/2026 (01/12 - 31/12)".
 */
export function formatMonthPeriodLabel(year, month, startDay = 1) {
  const { start, end } = getMonthPeriod(year, month, startDay);
  return `${pad2(month)}/${year} (${formatShortDM(start)} - ${formatShortDM(end)})`;
}

/**
 * Tìm { year, month } của kỳ tháng chứa dateKey, tôn trọng startDay (1..28).
 */
export function getPeriodForDate(dateKey, startDay = 1) {
  const dt = parseDateKey(dateKey);
  if (!dt) return null;
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  const sd = Math.max(1, Math.min(28, Math.trunc(Number(startDay) || 1)));
  if (sd === 1) return { year: y, month: m };
  if (dt.getDate() >= sd) return { year: y, month: m };
  return m === 1 ? { year: y - 1, month: 12 } : { year: y, month: m - 1 };
}

/**
 * Trả về danh sách 12 kỳ tháng trong năm tài chính (tôn trọng yearStartMonth 1..12 và monthStartDay 1..28).
 */
export function getYearPeriods(year, yearStartMonth = 1, monthStartDay = 1) {
  const ysm = Math.max(1, Math.min(12, Math.trunc(Number(yearStartMonth) || 1)));
  const periods = [];
  for (let i = 0; i < 12; i++) {
    const shifted = shiftMonth(year, ysm, i);
    const { start, end } = getMonthPeriod(shifted.year, shifted.month, monthStartDay);
    periods.push({
      index: i,
      year: shifted.year,
      month: shifted.month,
      label: `T${shifted.month}`,
      title: S.monthLabel(shifted.month),
      start,
      end,
    });
  }
  return periods;
}

/**
 * Tính khoảng ngày của cả năm tài chính { start, end, months }.
 */
export function getYearPeriod(year, yearStartMonth = 1, monthStartDay = 1) {
  const months = getYearPeriods(year, yearStartMonth, monthStartDay);
  return {
    start: months[0].start,
    end: months[months.length - 1].end,
    months,
  };
}

/**
 * Định dạng nhãn năm: "2026 (01/01 - 31/12)".
 */
export function formatYearPeriodLabel(year, yearStartMonth = 1, monthStartDay = 1) {
  const { start, end } = getYearPeriod(year, yearStartMonth, monthStartDay);
  return `${year} (${formatShortDM(start)} - ${formatShortDM(end)})`;
}

/**
 * Tìm năm tài chính chứa dateKey.
 */
export function getYearForDate(dateKey, yearStartMonth = 1, monthStartDay = 1) {
  const p = getPeriodForDate(dateKey, monthStartDay);
  if (!p) return new Date().getFullYear();
  const ysm = Math.max(1, Math.min(12, Math.trunc(Number(yearStartMonth) || 1)));
  return p.month >= ysm ? p.year : p.year - 1;
}

/**
 * Lùi hoặc tiến 1 tháng (month: 1..12).
 */
export function shiftMonth(year, month, delta) {
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

/**
 * Định dạng gọn YYYY-MM-DD -> "15/12 (Thứ 3)".
 */
export function formatShortDateWithWeekday(dateKey) {
  const dt = parseDateKey(dateKey);
  if (!dt) return '';
  return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)} (${getWeekdayLabel(dateKey)})`;
}

/**
 * Phân tích ngày gõ tay dạng dd/mm/yyyy (hoặc d/m/yyyy, dd-mm-yyyy) -> YYYY-MM-DD hoặc null.
 */
export function parseDMY(input) {
  if (typeof input !== 'string') return null;
  const m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(input.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const key = `${year}-${pad2(month)}-${pad2(day)}`;
  return isValidDateKey(key) ? key : null;
}

/**
 * Số ngày trong một tháng (month: 1..12).
 */
export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/**
 * Hàm chung tính kỳ tháng khi "ngày bắt đầu của tháng" có thể khác 1 (AGENTS.md mục 8).
 * month: 1..12, startDay: 1..28.
 * Trả về { start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' }.
 */
export function getMonthPeriod(year, month, startDay = 1) {
  const sd = Math.max(1, Math.min(28, Math.trunc(Number(startDay) || 1)));
  if (sd === 1) {
    const last = daysInMonth(year, month);
    return {
      start: `${year}-${pad2(month)}-01`,
      end: `${year}-${pad2(month)}-${pad2(last)}`,
    };
  }
  const startClamped = Math.min(sd, daysInMonth(year, month));
  const start = `${year}-${pad2(month)}-${pad2(startClamped)}`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextStartClamped = Math.min(sd, daysInMonth(nextYear, nextMonth));
  const nextStart = `${nextYear}-${pad2(nextMonth)}-${pad2(nextStartClamped)}`;
  return {
    start,
    end: addDays(nextStart, -1),
  };
}

/**
 * Sinh lưới ô ngày cho tháng/kỳ (số hàng vừa khít: 4, 5 hoặc 6 hàng × 7 cột).
 * firstDayOfWeek: 0 = Chủ nhật, 1 = Thứ hai (mặc định).
 * startDay: ngày bắt đầu tháng (1..28, mặc định 1).
 */
export function getMonthGrid(year, month, firstDayOfWeek = 1, startDay = 1) {
  const { start, end } = getMonthPeriod(year, month, startDay);
  const startDt = parseDateKey(start);
  const endDt = parseDateKey(end);

  const startOffset = (startDt.getDay() - firstDayOfWeek + 7) % 7;
  const endOffset = (firstDayOfWeek + 6 - endDt.getDay() + 7) % 7;

  const gridStart = new Date(
    startDt.getFullYear(),
    startDt.getMonth(),
    startDt.getDate() - startOffset,
    12,
    0,
    0,
    0,
  );
  const gridEnd = new Date(
    endDt.getFullYear(),
    endDt.getMonth(),
    endDt.getDate() + endOffset,
    12,
    0,
    0,
    0,
  );

  const cells = [];
  for (
    let cur = new Date(gridStart);
    cur <= gridEnd;
    cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1, 12, 0, 0, 0)
  ) {
    const dateKey = toDateKey(cur);
    cells.push({
      dateKey,
      day: cur.getDate(),
      inMonth: dateKey >= start && dateKey <= end,
      weekday: cur.getDay(),
    });
  }
  return cells;
}

/**
 * Trả về danh sách 7 nhãn thứ ngắn bắt đầu từ firstDayOfWeek (mặc định Thứ hai).
 */
export function getOrderedWeekdaysShort(firstDayOfWeek = 1) {
  const result = [];
  for (let i = 0; i < 7; i++) {
    const idx = (firstDayOfWeek + i) % 7;
    result.push({ idx, label: S.weekdaysShort[idx] });
  }
  return result;
}
