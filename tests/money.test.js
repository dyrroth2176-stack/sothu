import { describe, it, expect } from 'vitest';
import {
  formatCompactMoney,
  formatMoney,
  formatNumber,
  parseMoney,
} from '../src/lib/money.js';

describe('money.js', () => {
  it('định dạng số nguyên với dấu chấm phân tách hàng nghìn', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(500)).toBe('500');
    expect(formatNumber(123456)).toBe('123.456');
    expect(formatNumber(1250000)).toBe('1.250.000');
    expect(formatNumber(-50000)).toBe('-50.000');
    expect(formatNumber(123456, ',')).toBe('123,456');
  });

  it('định dạng tiền tệ ₫ chuẩn và tuỳ chọn dấu +/-', () => {
    expect(formatMoney(123456)).toBe('123.456₫');
    expect(formatMoney(0)).toBe('0₫');
    expect(formatMoney(-123456)).toBe('-123.456₫');
    expect(formatMoney(123456, { showSign: true })).toBe('+123.456₫');
    expect(formatMoney(0, { showSign: true })).toBe('0₫');
    expect(formatMoney(-50000, { showSign: true })).toBe('-50.000₫');
  });

  it('phân tích chuỗi tiền về số nguyên đồng', () => {
    expect(parseMoney('123.456₫')).toBe(123456);
    expect(parseMoney('1.250.000')).toBe(1250000);
    expect(parseMoney('  50 000 đ ')).toBe(50000);
    expect(parseMoney('-50.000₫')).toBe(-50000);
    expect(parseMoney('−50.000')).toBe(-50000);
    expect(parseMoney('')).toBe(0);
    expect(parseMoney('abc')).toBe(0);
    expect(parseMoney(null)).toBe(0);
    expect(parseMoney(12345.9)).toBe(12345);
  });

  it('định dạng rút gọn cho ô lịch', () => {
    expect(formatCompactMoney(0)).toBe('0');
    expect(formatCompactMoney(950)).toBe('950');
    expect(formatCompactMoney(45000)).toBe('45k');
    expect(formatCompactMoney(500000)).toBe('500k');
    expect(formatCompactMoney(1000000)).toBe('1tr');
    expect(formatCompactMoney(1200000)).toBe('1,2tr');
    expect(formatCompactMoney(1250000)).toBe('1,2tr');
    expect(formatCompactMoney(500000000)).toBe('500tr');
    expect(formatCompactMoney(1200000000)).toBe('1,2tỷ');
    expect(formatCompactMoney(-1500000)).toBe('-1,5tr');
  });
});
