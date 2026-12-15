// Biểu đồ cột T1..T12 tự vẽ bằng SVG (Báo cáo trong năm, mục 4.3).
import { formatCompactMoney } from '../lib/money.js';
import { S } from '../lib/strings.js';

function niceStep(range, ticks = 4) {
  if (range <= 0) return 1;
  const rough = range / ticks;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow;
  let niceFrac = 1;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 5) niceFrac = 5;
  else niceFrac = 10;
  return niceFrac * pow;
}

/**
 * Vẽ biểu đồ cột 12 tháng.
 * months: [{ label, income, expense, net }]
 * metric: 'expense' | 'income' | 'net'
 */
export function renderBarsSvg({ months, metric = 'expense' }) {
  const width = 340;
  const height = 210;
  const padL = 52;
  const padR = 8;
  const padT = 14;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = months.map((m) => (metric === 'income' ? m.income : metric === 'net' ? m.net : m.expense));
  const rawMax = Math.max(0, ...values);
  const rawMin = Math.min(0, ...values);

  let maxVal = rawMax;
  let minVal = rawMin;
  if (maxVal === 0 && minVal === 0) {
    maxVal = 100000;
  } else {
    const step = niceStep(maxVal - minVal, 4);
    maxVal = Math.ceil(maxVal / step) * step;
    minVal = Math.floor(minVal / step) * step;
  }

  const span = Math.max(1, maxVal - minVal);
  const yOf = (v) => padT + ((maxVal - v) / span) * plotH;
  const zeroY = yOf(0);

  // Vạch lưới trục Y (5 mốc)
  const gridCount = 4;
  const gridSvg = [];
  for (let i = 0; i <= gridCount; i++) {
    const v = minVal + (span * i) / gridCount;
    const y = yOf(v);
    gridSvg.push(`
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="var(--line)" stroke-width="${v === 0 ? '1.3' : '0.8'}" />
      <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--text-dim)" font-size="9.5">${formatCompactMoney(Math.round(v))}</text>
    `);
  }

  const slotW = plotW / months.length;
  const barW = Math.max(8, Math.min(16, slotW * 0.56));

  const barsSvg = months
    .map((m, idx) => {
      const v = values[idx];
      const cx = padL + slotW * idx + slotW / 2;
      const x = cx - barW / 2;
      const y = v >= 0 ? yOf(v) : zeroY;
      const h = Math.max(v === 0 ? 0 : 2, Math.abs(yOf(v) - zeroY));
      const fill =
        metric === 'income'
          ? 'var(--income)'
          : metric === 'expense'
            ? 'var(--expense)'
            : v >= 0
              ? 'var(--income)'
              : 'var(--expense)';
      return `
        ${h > 0 ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${fill}" />` : ''}
        <text x="${cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="var(--text-dim)" font-size="9.5">${m.label}</text>
      `;
    })
    .join('');

  return `
    <div class="chart-box">
      <svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="${S.report.barsAria}">
        ${gridSvg.join('')}
        ${barsSvg}
      </svg>
    </div>
  `;
}
