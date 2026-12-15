import { describe, it, expect } from 'vitest';
import {
  addDays,
  formatDateDMY,
  formatDateWithWeekday,
  formatShortDateWithWeekday,
  getDefaultDate,
  getMonthGrid,
  getMonthPeriod,
  getWeekdayLabel,
  isValidDateKey,
  parseDateKey,
  parseDMY,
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

  it('tính kỳ tháng cho cả startDay = 1 và startDay != 1', () => {
    expect(getMonthPeriod(2026, 12, 1)).toEqual({
      start: '2026-12-01',
      end: '2026-12-31',
    });
    expect(getMonthPeriod(2026, 12, 15)).toEqual({
      start: '2026-12-15',
      end: '2027-01-14',
    });
    expect(getMonthPeriod(2026, 1, 28)).toEqual({
      start: '2026-01-28',
      end: '2026-02-27',
    });
  });

  it('sinh lưới lịch 42 ô cho hộp chọn ngày', () => {
    const grid = getMonthGrid(2026, 12, 1); // Thứ 2 đầu tuần
    expect(grid).toHaveLength(42);
    expect(grid[0].weekday).toBe(1); // T2
    const dec15 = grid.find((c) => c.dateKey === '2026-12-15');
    expect(dec15).toMatchObject({ day: 15, inMonth: true, weekday: 2 });
  });
});
