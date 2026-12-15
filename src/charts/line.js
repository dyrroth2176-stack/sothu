// Biểu đồ đường/điểm thay đổi số dư theo năm tự vẽ bằng SVG (mục 4.3).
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
 * Vẽ biểu đồ điểm/đường thay đổi số dư 12 tháng.
 * months: [{ label, balance: number | null, hasData: boolean }]
 */
export function renderBalanceLineSvg({ months }) {
  const width = 340;
  const height = 210;
  const padL = 56;
  const padR = 12;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const validVals = months.filter((m) => m.hasData && m.balance !== null).map((m) => m.balance);
  let maxVal = validVals.length ? Math.max(0, ...validVals) : 100000;
  let minVal = validVals.length ? Math.min(0, ...validVals) : 0;

  if (maxVal === minVal) {
    if (maxVal === 0) maxVal = 100000;
    else if (maxVal > 0) minVal = 0;
    else maxVal = 0;
  } else {
    const step = niceStep(maxVal - minVal, 4);
    maxVal = Math.ceil(maxVal / step) * step;
    minVal = Math.floor(minVal / step) * step;
  }

  const span = Math.max(1, maxVal - minVal);
  const yOf = (v) => padT + ((maxVal - v) / span) * plotH;
  const slotW = plotW / Math.max(1, months.length - 1);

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

  const points = [];
  const xLabels = months
    .map((m, idx) => {
      const x = padL + slotW * idx;
      if (m.hasData && m.balance !== null) {
        points.push({ x, y: yOf(m.balance), val: m.balance });
      }
      return `<text x="${x.toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="var(--text-dim)" font-size="9.5">${m.label}</text>`;
    })
    .join('');

  const polyline =
    points.length >= 2
      ? `<polyline points="${points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" fill="none" stroke="var(--income)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />`
      : '';

  const dots = points
    .map(
      (p) =>
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="${p.val >= 0 ? 'var(--income)' : 'var(--expense)'}" stroke="var(--surface)" stroke-width="1.5" />`,
    )
    .join('');

  return `
    <div class="chart-box">
      <svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="${S.report.lineAria}">
        ${gridSvg.join('')}
        ${polyline}
        ${dots}
        ${xLabels}
      </svg>
    </div>
  `;
}
