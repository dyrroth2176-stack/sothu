// Nơi duy nhất định dạng và phân tích tiền tệ (luôn lưu số nguyên đồng).
export const CURRENCY_SYMBOL = '₫';
const MAX_SAFE_AMOUNT = 999_999_999_999; // 999 tỷ đồng

function toIntAmount(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    return Math.trunc(value);
  }
  return parseMoney(value);
}

/**
 * Định dạng số nguyên kèm dấu phân tách hàng nghìn (vd: 123456 -> "123.456").
 */
export function formatNumber(value, sep = '.') {
  const n = toIntAmount(value);
  const sign = n < 0 ? '-' : '';
  const digits = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return sign + digits;
}

/**
 * Định dạng số tiền đầy đủ kèm ký hiệu ₫ (vd: 123456 -> "123.456₫").
 */
export function formatMoney(value, options = {}) {
  const { showSign = false, symbol = CURRENCY_SYMBOL, sep = '.' } = options;
  const n = toIntAmount(value);
  const absFormatted = formatNumber(Math.abs(n), sep);
  if (n < 0) return `-${absFormatted}${symbol}`;
  if (showSign && n > 0) return `+${absFormatted}${symbol}`;
  return `${absFormatted}${symbol}`;
}

/**
 * Phân tích chuỗi tiền (vd: "1.250.000₫", " 50.000 ") về số nguyên đồng.
 * Trả về 0 nếu rỗng hoặc không hợp lệ.
 */
export function parseMoney(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return 0;
    const n = Math.trunc(input);
    return Math.abs(n) > MAX_SAFE_AMOUNT ? 0 : n;
  }
  if (typeof input !== 'string') return 0;
  const trimmed = input.trim();
  if (!trimmed) return 0;
  const negative = trimmed.startsWith('-') || trimmed.startsWith('−');
  const digits = trimmed.replace(/\D+/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  if (!Number.isSafeInteger(n) || n > MAX_SAFE_AMOUNT) return 0;
  return negative && n > 0 ? -n : n;
}

/**
 * Định dạng gọn cho ô lịch / biểu đồ:
 * 1.250.000 -> "1,2tr", 500.000.000 -> "500tr", 45.000 -> "45k", 950 -> "950".
 */
export function formatCompactMoney(value) {
  const n = toIntAmount(value);
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);

  function fmtUnit(divisor, suffix) {
    const scaled = Math.floor((abs * 10) / divisor) / 10;
    const text = Number.isInteger(scaled)
      ? String(scaled)
      : scaled.toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${sign}${text}${suffix}`;
  }

  if (abs >= 1_000_000_000) return fmtUnit(1_000_000_000, 'tỷ');
  if (abs >= 1_000_000) return fmtUnit(1_000_000, 'tr');
  if (abs >= 1_000) return fmtUnit(1_000, 'k');
  return `${sign}${abs}`;
}
