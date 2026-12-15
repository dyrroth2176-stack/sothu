import { describe, it, expect } from 'vitest';
import {
  addDays,
  formatDateDMY,
  formatDateWithWeekday,
  formatMonthPeriodLabel,
  formatShortDateWithWeekday,
  getDefaultDate,
  getMonthGrid,
  getMonthPeriod,
  getOrderedWeekdaysShort,
  getPeriodForDate,
  getWeekdayLabel,
  isValidDateKey,
  parseDateKey,
  parseDMY,
  shiftMonth,
  toDateKey,
} from '../src/lib/dates.js';

describe('dates.js', () => {
  it('chuyển Date local sang YYYY-MM-DD không bị lệch múi giờ', () => {
    expect(toDateKey(new Date(2026, 11, 15, 0, 5, 0))).toBe('2026-12-15');
    expect(toDateKey(new Date(2026, 0, 1, 23, 59, 59))).toBe('2026-01-01');
  });

  it('kiểm tra và phân tích chuỗi ngày hợp lệ/không hợp lệ', () => {
    expect(isValidDateKey('2026-12-15')).toBe(true);
    expect(isValidDateKey('2024-02-29')).toBe(true); // năm nhuận
    expect(isValidDateKey('2026-02-29')).toBe(false); // không nhuận
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(parseDateKey('invalid')).toBeNull();
  });

  it('áp dụng giờ chốt ngày 05:00 đúng (02:00 thuộc ngày hôm trước)', () => {
    const at2am = new Date(2026, 11, 15, 2, 0, 0);
    const at459am = new Date(2026, 11, 15, 4, 59, 0);
    const at5am = new Date(2026, 11, 15, 5, 0, 0);
    const at23pm = new Date(2026, 11, 15, 23, 30, 0);

    expect(getDefaultDate(at2am, '05:00')).toBe('2026-12-14');
    expect(getDefaultDate(at459am, '05:00')).toBe('2026-12-14');
    expect(getDefaultDate(at5am, '05:00')).toBe('2026-12-15');
    expect(getDefaultDate(at23pm, '05:00')).toBe('2026-12-15');

    // Qua mốc năm mới lúc 01:30 ngày 01/01/2027 -> vẫn tính ngày 31/12/2026
    expect(getDefaultDate(new Date(2027, 0, 1, 1, 30, 0), '05:00')).toBe('2026-12-31');
  });

  it('cộng/trừ ngày qua cuối tháng, cuối năm, năm nhuận', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('định dạng dd/mm/yyyy và thứ tiếng Việt', () => {
    expect(formatDateDMY('2026-12-15')).toBe('15/12/2026');
    expect(getWeekdayLabel('2026-12-15')).toBe('Thứ 3');
    expect(formatDateWithWeekday('2026-12-15')).toBe('15/12/2026 (Thứ 3)');
    expect(formatShortDateWithWeekday('2026-12-15')).toBe('15/12 (Thứ 3)');
    expect(getWeekdayLabel('2026-12-20')).toBe('Chủ nhật');
  });

  it('phân tích chuỗi gõ tay dd/mm/yyyy', () => {
    expect(parseDMY('15/12/2026')).toBe('2026-12-15');
    expect(parseDMY('5/1/2026')).toBe('2026-01-05');
    expect(parseDMY('15-12-2026')).toBe('2026-12-15');
    expect(parseDMY('31/02/2026')).toBeNull();
    expect(parseDMY('abc')).toBeNull();
  });

  it('tính kỳ tháng và nhãn kỳ cho cả startDay = 1 và startDay != 1', () => {
    expect(getMonthPeriod(2026, 12, 1)).toEqual({
      start: '2026-12-01',
      end: '2026-12-31',
    });
    expect(formatMonthPeriodLabel(2026, 12, 1)).toBe('12/2026 (01/12 - 31/12)');

    expect(getMonthPeriod(2026, 12, 15)).toEqual({
      start: '2026-12-15',
      end: '2027-01-14',
    });
    expect(formatMonthPeriodLabel(2026, 12, 15)).toBe('12/2026 (15/12 - 14/01)');

    expect(getMonthPeriod(2026, 1, 28)).toEqual({
      start: '2026-01-28',
      end: '2026-02-27',
    });

    // Tìm kỳ chứa ngày khi startDay != 1
    expect(getPeriodForDate('2026-12-15', 15)).toEqual({ year: 2026, month: 12 });
    expect(getPeriodForDate('2026-12-14', 15)).toEqual({ year: 2026, month: 11 });
    expect(getPeriodForDate('2027-01-10', 15)).toEqual({ year: 2026, month: 12 });
    expect(getPeriodForDate('2027-01-05', 15)).toEqual({ year: 2026, month: 12 });

    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
  });

  it('sinh lưới tháng đúng với đầu tuần T2 và CN', () => {
    // 12/2026 bắt đầu Thứ 3 (weekday=2), 31 ngày -> T2 đầu tuần: 5 hàng (35 ô)
    const gridMon = getMonthGrid(2026, 12, 1);
    expect(gridMon).toHaveLength(35);
    expect(gridMon[0]).toMatchObject({ dateKey: '2026-11-30', weekday: 1, inMonth: false });
    expect(gridMon[gridMon.length - 1]).toMatchObject({ dateKey: '2027-01-03', weekday: 0, inMonth: false });
    expect(gridMon.filter((c) => c.inMonth)).toHaveLength(31);
    expect(getOrderedWeekdaysShort(1).map((w) => w.label)).toEqual(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);

    // CN đầu tuần: 12/2026 bắt đầu Thứ 3 -> offset=2, 31 ngày -> 33 ô -> 5 hàng (35 ô)
    const gridSun = getMonthGrid(2026, 12, 0);
    expect(gridSun).toHaveLength(35);
    expect(gridSun[0]).toMatchObject({ dateKey: '2026-11-29', weekday: 0, inMonth: false });
    expect(gridSun[gridSun.length - 1]).toMatchObject({ dateKey: '2027-01-02', weekday: 6, inMonth: false });
    expect(getOrderedWeekdaysShort(0).map((w) => w.label)).toEqual(['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']);
  });

  it('sinh lưới tháng 2 năm nhuận 2028 có đủ 29 ngày', () => {
    const grid = getMonthGrid(2028, 2, 1);
    const inMonth = grid.filter((c) => c.inMonth);
    expect(inMonth).toHaveLength(29);
    expect(inMonth[0].dateKey).toBe('2028-02-01');
    expect(inMonth[inMonth.length - 1].dateKey).toBe('2028-02-29');
    expect(grid.length % 7).toBe(0);
  });

  it('sinh đủ 6 hàng (42 ô) cho tháng cần 6 hàng (vd: 08/2026 đầu tuần T2)', () => {
    // 01/08/2026 là Thứ 7 (offset=5 với tuần T2), 31 ngày -> 5+31=36 -> 6 hàng = 42 ô
    const grid = getMonthGrid(2026, 8, 1);
    expect(grid).toHaveLength(42);
    expect(grid[0].weekday).toBe(1);
    expect(grid.filter((c) => c.inMonth)).toHaveLength(31);
    expect(grid.find((c) => c.dateKey === '2026-08-31')?.inMonth).toBe(true);
  });

  it('sinh lưới đúng khi ngày bắt đầu tháng != 1', () => {
    const grid = getMonthGrid(2026, 12, 1, 15); // 15/12/2026 - 14/01/2027 (31 ngày)
    const inPeriod = grid.filter((c) => c.inMonth);
    expect(inPeriod).toHaveLength(31);
    expect(inPeriod[0].dateKey).toBe('2026-12-15');
    expect(inPeriod[inPeriod.length - 1].dateKey).toBe('2027-01-14');
    expect(grid.length % 7).toBe(0);
  });
});
