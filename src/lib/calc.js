// Bộ tính biểu thức cho bàn phím máy tính (không dùng eval).
import { formatNumber } from './money.js';

const OP_MAP = {
  '+': '+',
  '-': '-',
  '−': '-',
  '*': '*',
  '×': '*',
  '/': '/',
  '÷': '/',
};

const DISPLAY_OP = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

const MAX_OPERAND_DIGITS = 12; // tới 999 tỷ đồng
const MAX_SAFE_VALUE = 999_999_999_999;

function normalizeRaw(expr) {
  if (typeof expr !== 'string') return '';
  return expr
    .replace(/\s+/g, '')
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
}

function tokenize(expr) {
  const raw = normalizeRaw(expr);
  if (!raw) return [];

  const tokens = [];
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];

    // Dấu trừ đầu biểu thức (số âm)
    if (ch === '-' && tokens.length === 0) {
      let numStr = '-';
      i++;
      while (i < raw.length && /[\d.]/.test(raw[i])) {
        if (raw[i] !== '.') numStr += raw[i];
        i++;
      }
      if (numStr === '-') return null;
      tokens.push({ type: 'num', value: Number(numStr) });
      continue;
    }

    if (/[\d.]/.test(ch)) {
      let digits = '';
      while (i < raw.length && /[\d.]/.test(raw[i])) {
        if (raw[i] !== '.') digits += raw[i];
        i++;
      }
      if (!digits) return null;
      tokens.push({ type: 'num', value: Number(digits) });
      continue;
    }

    if (OP_MAP[ch]) {
      tokens.push({ type: 'op', value: OP_MAP[ch] });
      i++;
      continue;
    }

    return null;
  }

  return tokens;
}

/**
 * Kiểm tra biểu thức có chứa phép toán nhị phân không.
 */
export function hasOperator(expr) {
  const raw = normalizeRaw(expr);
  if (!raw) return false;
  const body = raw.startsWith('-') ? raw.slice(1) : raw;
  return /[+\-*/]/.test(body);
}

/**
 * Tính giá trị biểu thức số học, trả về số nguyên đồng.
 * Trả về { ok: true, value: number } hoặc { ok: false, error: 'div0' | 'syntax' | 'overflow' }.
 */
export function evaluateExpression(expr) {
  const tokens = tokenize(expr);
  if (tokens === null) return { ok: false, error: 'syntax' };
  if (tokens.length === 0) return { ok: true, value: 0 };

  // Nếu người dùng bấm = / OK khi vừa gõ toán tử ở cuối, bỏ toán tử cuối.
  const list = [...tokens];
  while (list.length > 0 && list[list.length - 1].type === 'op') {
    list.pop();
  }
  if (list.length === 0) return { ok: true, value: 0 };

  // Kiểm tra xen kẽ num - op - num
  for (let i = 0; i < list.length; i++) {
    const expected = i % 2 === 0 ? 'num' : 'op';
    if (list[i].type !== expected) return { ok: false, error: 'syntax' };
  }

  // Bước 1: nhân / chia trước (trái sang phải)
  const addSub = [list[0].value];
  for (let i = 1; i < list.length; i += 2) {
    const op = list[i].value;
    const rhs = list[i + 1].value;
    if (op === '*') {
      addSub[addSub.length - 1] *= rhs;
    } else if (op === '/') {
      if (rhs === 0) return { ok: false, error: 'div0' };
      addSub[addSub.length - 1] /= rhs;
    } else {
      addSub.push(op, rhs);
    }
  }

  // Bước 2: cộng / trừ
  let acc = addSub[0];
  for (let i = 1; i < addSub.length; i += 2) {
    const op = addSub[i];
    const rhs = addSub[i + 1];
    acc = op === '+' ? acc + rhs : acc - rhs;
  }

  if (!Number.isFinite(acc)) return { ok: false, error: 'overflow' };
  const rounded = Math.round(acc);
  if (!Number.isSafeInteger(rounded) || Math.abs(rounded) > MAX_SAFE_VALUE) {
    return { ok: false, error: 'overflow' };
  }
  return { ok: true, value: rounded === 0 ? 0 : rounded };
}

/**
 * Định dạng biểu thức để hiển thị đẹp (vd: "1250000+50000" -> "1.250.000 + 50.000").
 */
export function formatExpression(expr, sep = '.') {
  const raw = normalizeRaw(expr);
  if (!raw) return '0';

  const parts = [];
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '-' && parts.length === 0) {
      let digits = '';
      i++;
      while (i < raw.length && /[\d.]/.test(raw[i])) {
        if (raw[i] !== '.') digits += raw[i];
        i++;
      }
      parts.push(digits ? `-${formatNumber(Number(digits), sep)}` : '-');
      continue;
    }
    if (/[\d.]/.test(ch)) {
      let digits = '';
      while (i < raw.length && /[\d.]/.test(raw[i])) {
        if (raw[i] !== '.') digits += raw[i];
        i++;
      }
      if (digits) parts.push(formatNumber(Number(digits), sep));
      continue;
    }
    if (DISPLAY_OP[ch]) {
      parts.push(` ${DISPLAY_OP[ch]} `);
      i++;
      continue;
    }
    i++;
  }

  return parts.join('').trim() || '0';
}

/**
 * Xử lý từng phím bấm trên bàn phím máy tính, trả về chuỗi biểu thức thô mới.
 * Phím hỗ trợ: '0'..'9', '00', '000', '+', '−', '-', '×', '*', '÷', '/', 'AC', 'Del'.
 */
export function appendCalcKey(expr, key) {
  const raw = normalizeRaw(expr).replace(/\./g, '');

  if (key === 'AC') return '';
  if (key === 'Del') return raw.slice(0, -1);

  if (/^(0|00|000|[1-9])$/.test(key)) {
    // Tách phần toán hạng cuối cùng
    const lastOpIdx = Math.max(
      raw.lastIndexOf('+'),
      raw.lastIndexOf('-'),
      raw.lastIndexOf('*'),
      raw.lastIndexOf('/'),
    );
    const prefix = lastOpIdx >= 0 ? raw.slice(0, lastOpIdx + 1) : '';
    const current = lastOpIdx >= 0 ? raw.slice(lastOpIdx + 1) : raw;

    if (current === '' || current === '0') {
      if (key === '0' || key === '00' || key === '000') {
        return prefix + '0';
      }
      return prefix + key;
    }
    if (current.length + key.length > MAX_OPERAND_DIGITS) {
      return raw;
    }
    return prefix + current + key;
  }

  const op = OP_MAP[key];
  if (op) {
    if (!raw || raw === '-') return raw;
    const last = raw[raw.length - 1];
    if (OP_MAP[last]) {
      return raw.slice(0, -1) + op;
    }
    return raw + op;
  }

  return raw;
}
