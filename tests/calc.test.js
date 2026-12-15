import { describe, it, expect } from 'vitest';
import {
  appendCalcKey,
  evaluateExpression,
  formatExpression,
  hasOperator,
} from '../src/lib/calc.js';

describe('calc.js', () => {
  it('tính đúng 1.250.000 + 50.000 = 1.300.000', () => {
    expect(evaluateExpression('1.250.000 + 50.000')).toEqual({ ok: true, value: 1300000 });
  });

  it('tôn trọng thứ tự ưu tiên nhân/chia trước cộng/trừ', () => {
    expect(evaluateExpression('100.000 + 50.000 × 2')).toEqual({ ok: true, value: 200000 });
    expect(evaluateExpression('500.000 − 120.000 ÷ 3')).toEqual({ ok: true, value: 460000 });
    expect(evaluateExpression('1.000.000 ÷ 4 × 3')).toEqual({ ok: true, value: 750000 });
  });

  it('làm tròn về số nguyên đồng khi chia lẻ', () => {
    expect(evaluateExpression('100.000 ÷ 3')).toEqual({ ok: true, value: 33333 });
  });

  it('bắt lỗi chia cho 0 và cú pháp sai', () => {
    expect(evaluateExpression('100.000 ÷ 0')).toEqual({ ok: false, error: 'div0' });
    expect(evaluateExpression('100 + * 50')).toEqual({ ok: false, error: 'syntax' });
  });

  it('xử lý chuỗi rỗng và toán tử thừa ở cuối', () => {
    expect(evaluateExpression('')).toEqual({ ok: true, value: 0 });
    expect(evaluateExpression('1.250.000 +')).toEqual({ ok: true, value: 1250000 });
  });

  it('định dạng biểu thức với dấu chấm hàng nghìn', () => {
    expect(formatExpression('1250000+50000')).toBe('1.250.000 + 50.000');
    expect(formatExpression('50000*3')).toBe('50.000 × 3');
    expect(formatExpression('')).toBe('0');
  });

  it('xử lý chuỗi phím bấm bàn phím máy tính', () => {
    let expr = '';
    for (const k of ['1', '2', '5', '0', '000', '+', '5', '0', '000']) {
      expr = appendCalcKey(expr, k);
    }
    expect(expr).toBe('1250000+50000');
    expect(hasOperator(expr)).toBe(true);
    expect(evaluateExpression(expr)).toEqual({ ok: true, value: 1300000 });

    // Đổi toán tử khi bấm liên tiếp
    expect(appendCalcKey('50000+', '×')).toBe('50000*');
    // Xóa lùi và AC
    expect(appendCalcKey('1250', 'Del')).toBe('125');
    expect(appendCalcKey('1250+50', 'AC')).toBe('');
  });
});
