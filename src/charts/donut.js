// Biểu đồ Donut tự vẽ bằng SVG (mục 4.3 đặc tả).
import { formatCompactMoney } from '../lib/money.js';
import { formatPercent } from '../lib/reports.js';
import { S } from '../lib/strings.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function polar(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function donutArcPath(cx, cy, rOuter, rInner, startDeg, endDeg) {
  const large = endDeg - startDeg > 180 ? 1 : 0;
  const p1 = polar(cx, cy, rOuter, startDeg);
  const p2 = polar(cx, cy, rOuter, endDeg);
  const p3 = polar(cx, cy, rInner, endDeg);
  const p4 = polar(cx, cy, rInner, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Vẽ biểu đồ Donut SVG từ danh sách danh mục đã nhóm.
 * items: [{ catId, name, color, amount, percent }]
 */
export function renderDonutSvg({ items, total, emptyText = '' }) {
  if (!items || items.length === 0 || total <= 0) {
    return `
      <div class="chart-empty">
        <svg viewBox="0 0 220 180" class="donut-svg" aria-hidden="true">
          <circle cx="110" cy="90" r="56" fill="none" stroke="var(--surface-2)" stroke-width="26" />
        </svg>
        <p class="chart-empty__text">${escapeHtml(emptyText)}</p>
      </div>
    `;
  }

  const cx = 170;
  const cy = 105;
  const rOuter = 68;
  const rInner = 38;

  let shapes = '';
  const callouts = [];

  if (items.length === 1) {
    const only = items[0];
    shapes = `
      <circle cx="${cx}" cy="${cy}" r="${(rOuter + rInner) / 2}" fill="none" stroke="${only.color}" stroke-width="${rOuter - rInner}" />
    `;
    callouts.push({ item: only, midDeg: 180 });
  } else {
    let cursor = 0;
    for (const item of items) {
      const sweep = (item.amount / total) * 360;
      const startDeg = cursor;
      const endDeg = cursor + sweep;
      cursor = endDeg;
      if (sweep < 0.3) continue;
      shapes += `<path d="${donutArcPath(cx, cy, rOuter, rInner, startDeg, endDeg)}" fill="${item.color}" stroke="var(--bg)" stroke-width="1.2" />`;
      if (item.percent >= 5 && callouts.length < 6) {
        callouts.push({ item, midDeg: startDeg + sweep / 2 });
      }
    }
  }

  // Phân bố nhãn callout bên trái/phải không đè lên nhau
  const leftLabels = [];
  const rightLabels = [];
  for (const c of callouts) {
    const pEdge = polar(cx, cy, rOuter + 2, c.midDeg);
    const pMid = polar(cx, cy, rOuter + 14, c.midDeg);
    const isRight = pMid.x >= cx;
    const entry = { ...c, pEdge, pMid, y: pMid.y, isRight };
    if (isRight) rightLabels.push(entry);
    else leftLabels.push(entry);
  }

  function spreadY(list) {
    list.sort((a, b) => a.y - b.y);
    const minGap = 24;
    for (let i = 1; i < list.length; i++) {
      if (list[i].y - list[i - 1].y < minGap) {
        list[i].y = list[i - 1].y + minGap;
      }
    }
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].y > 194) list[i].y = 194;
      if (i > 0 && list[i].y - list[i - 1].y < minGap) {
        list[i - 1].y = list[i].y - minGap;
      }
    }
  }

  spreadY(leftLabels);
  spreadY(rightLabels);

  const labelSvg = [...leftLabels, ...rightLabels]
    .map((lb) => {
      const endX = lb.isRight ? cx + rOuter + 24 : cx - rOuter - 24;
      const textX = lb.isRight ? endX + 4 : endX - 4;
      const anchor = lb.isRight ? 'start' : 'end';
      const shortName = lb.item.name.length > 11 ? `${lb.item.name.slice(0, 10)}…` : lb.item.name;
      return `
        <polyline points="${lb.pEdge.x.toFixed(1)},${lb.pEdge.y.toFixed(1)} ${lb.pMid.x.toFixed(1)},${lb.y.toFixed(1)} ${endX.toFixed(1)},${lb.y.toFixed(1)}" fill="none" stroke="${lb.item.color}" stroke-width="1.2" />
        <text x="${textX.toFixed(1)}" y="${(lb.y - 2).toFixed(1)}" text-anchor="${anchor}" fill="var(--text-dim)" font-size="10">${formatPercent(lb.item.percent)}</text>
        <text x="${textX.toFixed(1)}" y="${(lb.y + 10).toFixed(1)}" text-anchor="${anchor}" fill="var(--text)" font-size="10.5" font-weight="600">${escapeHtml(shortName)}</text>
      `;
    })
    .join('');

  return `
    <div class="donut-wrap">
      <svg viewBox="0 0 340 212" class="donut-svg" role="img" aria-label="${S.report.donutAria}">
        ${shapes}
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="700">${escapeHtml(formatCompactMoney(total))}</text>
        ${labelSvg}
      </svg>
    </div>
  `;
}
