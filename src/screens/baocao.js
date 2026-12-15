// Màn hình Báo cáo (Mốc 3: mục 4.3 đặc tả).
import { S } from '../lib/strings.js';
import {
  getActiveBookId,
  getAllSettings,
  getCategories,
  getInitialBalance,
  getTransactionsByDateRange,
  listAllTransactionsByBook,
} from '../lib/db.js';
import {
  formatMonthPeriodLabel,
  formatShortDateWithWeekday,
  formatYearPeriodLabel,
  getDefaultDate,
  getMonthPeriod,
  getPeriodForDate,
  getYearForDate,
  getYearPeriod,
  shiftMonth,
} from '../lib/dates.js';
import { formatMoney } from '../lib/money.js';
import {
  buildAllTimeSummary,
  buildAnnualMonthlySeries,
  buildBalanceChangeSeries,
  formatPercent,
  groupByCategory,
  summarizeTransactions,
} from '../lib/reports.js';
import { renderDonutSvg } from '../charts/donut.js';
import { renderBarsSvg } from '../charts/bars.js';
import { renderBalanceLineSvg } from '../charts/line.js';
import { renderIconSvg } from '../ui/icons.js';
import { openMonthPicker } from '../ui/monthpicker.js';
import { navigate } from '../router.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const VALID_VIEWS = ['monthly', 'yearly', 'annualBars', 'allTime', 'balance'];

export function renderBaocao(root, params) {
  let destroyed = false;

  const state = {
    bookId: null,
    settings: null,
    initialBalance: 0,
    categoriesById: new Map(),
    view: 'monthly', // monthly | yearly | annualBars | allTime | balance
    kind: 'out', // out | in (cho donut)
    barMetric: 'expense', // expense | income | net (cho biểu đồ cột trong năm)
    year: 2026,
    month: 1,
    detailCatId: null,
    periodTxs: [],
    allBookTxs: [],
  };

  root.innerHTML = `<div class="baocao" id="baocao-screen"></div>`;
  const wrap = root.querySelector('#baocao-screen');

  function sep() {
    return state.settings?.currencySeparator || '.';
  }
  function monthStartDay() {
    return state.settings?.monthStartDay || 1;
  }
  function yearStartMonth() {
    return state.settings?.yearStartMonth || 1;
  }

  function currentHash() {
    const p = new URLSearchParams();
    p.set('view', state.view);
    p.set('kind', state.kind);
    p.set('y', String(state.year));
    p.set('m', String(state.month));
    if (state.view === 'annualBars') p.set('metric', state.barMetric);
    if (state.detailCatId) p.set('cat', state.detailCatId);
    return `#baocao?${p.toString()}`;
  }

  function syncUrl() {
    const h = currentHash();
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  async function loadData() {
    if (state.view === 'monthly') {
      const p = getMonthPeriod(state.year, state.month, monthStartDay());
      state.periodTxs = await getTransactionsByDateRange(state.bookId, p.start, p.end);
    } else if (state.view === 'yearly' || state.view === 'annualBars') {
      const p = getYearPeriod(state.year, yearStartMonth(), monthStartDay());
      state.periodTxs = await getTransactionsByDateRange(state.bookId, p.start, p.end);
    } else {
      state.allBookTxs = await listAllTransactionsByBook(state.bookId);
      state.periodTxs = state.allBookTxs;
    }
  }

  function renderPeriodBar() {
    if (state.view === 'allTime') return '';
    const isMonthly = state.view === 'monthly';
    const label = isMonthly
      ? formatMonthPeriodLabel(state.year, state.month, monthStartDay())
      : formatYearPeriodLabel(state.year, yearStartMonth(), monthStartDay());
    return `
      <section class="cal-bar">
        <button type="button" class="cal-bar__step" data-rep="prev" aria-label="${S.report.prevPeriod}">‹</button>
        <button type="button" class="cal-bar__label" data-rep="${isMonthly ? 'pick-month' : 'noop'}" ${isMonthly ? '' : 'disabled'}>
          <span>${label}</span>
          ${isMonthly ? `<span class="cal-bar__icon">${renderIconSvg('calendar', 18)}</span>` : ''}
        </button>
        <button type="button" class="cal-bar__step" data-rep="next" aria-label="${S.report.nextPeriod}">›</button>
      </section>
    `;
  }

  function renderSummaryCard(summary) {
    const s = sep();
    const expText = summary.expense > 0 ? `-${formatMoney(summary.expense, { sep: s })}` : `-${formatMoney(0, { sep: s })}`;
    const incText = `+${formatMoney(summary.income, { sep: s })}`;
    const netText = formatMoney(summary.net, { showSign: true, sep: s });
    const netCls = summary.net > 0 ? 'rep-val--in' : summary.net < 0 ? 'rep-val--out' : '';
    return `
      <section class="rep-summary">
        <div class="rep-summary__top">
          <div class="rep-summary__col">
            <span class="rep-summary__label">${S.report.expense}</span>
            <span class="rep-summary__num rep-val--out">${expText}</span>
          </div>
          <div class="rep-summary__col">
            <span class="rep-summary__label">${S.report.income}</span>
            <span class="rep-summary__num rep-val--in">${incText}</span>
          </div>
        </div>
        <div class="rep-summary__net">
          <span class="rep-summary__label">${S.report.net}</span>
          <span class="rep-summary__net-val ${netCls}">${netText}</span>
        </div>
      </section>
    `;
  }

  function renderCategoryBreakdown(txs) {
    const s = sep();
    const grouped = groupByCategory(txs, state.categoriesById, state.kind);
    const isOut = state.kind === 'out';
    return `
      <div class="rep-subtabs" role="tablist">
        <button type="button" role="tab" class="rep-subtab ${isOut ? 'rep-subtab--active rep-subtab--out' : ''}" aria-selected="${isOut}" data-rep-kind="out">${S.report.expense}</button>
        <button type="button" role="tab" class="rep-subtab ${!isOut ? 'rep-subtab--active rep-subtab--in' : ''}" aria-selected="${!isOut}" data-rep-kind="in">${S.report.income}</button>
      </div>
      <section class="rep-card">
        ${renderDonutSvg({ items: grouped.items, total: grouped.total, emptyText: S.report.noData })}
      </section>
      ${
        grouped.items.length > 0
          ? `<section class="rep-cat-list">
              ${grouped.items
                .map(
                  (item) => `
                  <button type="button" class="rep-cat-row" data-rep-cat="${item.catId}">
                    <span class="tx-row__icon" style="color:${item.color}">${renderIconSvg(item.icon, 20)}</span>
                    <span class="rep-cat-row__name">${escapeHtml(item.name)}</span>
                    <span class="rep-cat-row__amt">${formatMoney(item.amount, { sep: s })}</span>
                    <span class="rep-cat-row__pct">${formatPercent(item.percent)}</span>
                    <span class="rep-cat-row__chev" aria-hidden="true">›</span>
                  </button>
                `,
                )
                .join('')}
            </section>`
          : ''
      }
    `;
  }

  function renderCategoryDetail() {
    const s = sep();
    const grouped = groupByCategory(state.periodTxs, state.categoriesById, state.kind);
    const bucket = grouped.items.find((i) => i.catId === state.detailCatId);
    const cat = state.categoriesById.get(state.detailCatId);
    const catName = bucket?.name || cat?.name || S.input.unknownCategory;
    const catColor = bucket?.color || cat?.color || 'var(--text-dim)';
    const catIcon = bucket?.icon || cat?.icon || 'tag';
    const items = bucket ? bucket.transactions : [];
    const total = bucket ? bucket.amount : 0;
    const isOut = state.kind === 'out';

    wrap.innerHTML = `
      <div class="rep-detail-head">
        <button type="button" class="rep-back" data-rep="close-detail" aria-label="${S.report.back}">‹ ${S.report.back}</button>
        <div class="rep-detail-head__title">
          <span style="color:${catColor}">${renderIconSvg(catIcon, 20)}</span>
          <span>${escapeHtml(catName)}</span>
        </div>
        <span class="rep-detail-head__total ${isOut ? 'rep-val--out' : 'rep-val--in'}">${formatMoney(total, { sep: s })}</span>
      </div>
      ${renderPeriodBar()}
      ${
        items.length === 0
          ? `<p class="cal-day__empty">${S.report.noData}</p>`
          : `<div class="cal-day__card">
              ${items
                .map((tx) => {
                  const amountText = formatMoney(tx.kind === 'out' ? -tx.amount : tx.amount, {
                    showSign: true,
                    sep: s,
                  });
                  return `
                    <button type="button" class="tx-row" data-edit-tx="${tx.id}">
                      <span class="tx-row__icon" style="color:${catColor}">${renderIconSvg(catIcon, 20)}</span>
                      <span class="tx-row__main">
                        <span class="tx-row__cat">${formatShortDateWithWeekday(tx.date)}</span>
                        ${tx.note ? `<span class="tx-row__meta">${escapeHtml(tx.note)}</span>` : ''}
                      </span>
                      <span class="tx-row__amount ${tx.kind === 'out' ? 'tx-row__amount--out' : 'tx-row__amount--in'}">${amountText}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>`
      }
    `;

    bindEvents();
  }

  function renderAnnualBarsView() {
    const s = sep();
    const yp = getYearPeriod(state.year, yearStartMonth(), monthStartDay());
    const series = buildAnnualMonthlySeries(state.periodTxs, yp.months);
    const totalVal =
      state.barMetric === 'income'
        ? series.totalIncome
        : state.barMetric === 'net'
          ? series.totalNet
          : series.totalExpense;
    const totalCls =
      state.barMetric === 'income'
        ? 'rep-val--in'
        : state.barMetric === 'expense'
          ? 'rep-val--out'
          : totalVal > 0
            ? 'rep-val--in'
            : totalVal < 0
              ? 'rep-val--out'
              : '';

    return `
      ${renderPeriodBar()}
      <div class="seg seg--3" role="tablist">
        <button type="button" role="tab" class="seg__btn ${state.barMetric === 'expense' ? 'seg__btn--active seg__btn--out' : ''}" data-rep-metric="expense">${S.report.expense}</button>
        <button type="button" role="tab" class="seg__btn ${state.barMetric === 'income' ? 'seg__btn--active seg__btn--in' : ''}" data-rep-metric="income">${S.report.income}</button>
        <button type="button" role="tab" class="seg__btn ${state.barMetric === 'net' ? 'seg__btn--active' : ''}" data-rep-metric="net">${S.report.total}</button>
      </div>
      <section class="rep-card">
        ${renderBarsSvg({ months: series.months, metric: state.barMetric })}
      </section>
      <div class="rep-table">
        <div class="rep-table__row rep-table__row--strong">
          <span>${S.report.total}</span>
          <span class="${totalCls}">${formatMoney(totalVal, { showSign: state.barMetric === 'net', sep: s })}</span>
        </div>
        ${series.months
          .map((m) => {
            const v = state.barMetric === 'income' ? m.income : state.barMetric === 'net' ? m.net : m.expense;
            const cls =
              state.barMetric === 'income' && v > 0
                ? 'rep-val--in'
                : state.barMetric === 'expense' && v > 0
                  ? 'rep-val--out'
                  : state.barMetric === 'net'
                    ? v > 0
                      ? 'rep-val--in'
                      : v < 0
                        ? 'rep-val--out'
                        : ''
                    : '';
            return `
              <div class="rep-table__row">
                <span>${m.title}</span>
                <span class="${cls}">${formatMoney(v, { showSign: state.barMetric === 'net', sep: s })}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderAllTimeView() {
    const s = sep();
    const summary = buildAllTimeSummary(state.allBookTxs, state.initialBalance);
    const showInit = state.settings?.showInitialBalanceOnReport !== false;
    return `
      <section class="rep-table">
        <div class="rep-table__head">${S.report.allTimeTableTitle}</div>
        <div class="rep-table__row">
          <span>${S.report.income}</span>
          <span class="rep-val--in">${formatMoney(summary.income, { showSign: true, sep: s })}</span>
        </div>
        <div class="rep-table__row">
          <span>${S.report.expense}</span>
          <span class="rep-val--out">-${formatMoney(summary.expense, { sep: s })}</span>
        </div>
        <div class="rep-table__row">
          <span>${S.report.total}</span>
          <span class="${summary.net > 0 ? 'rep-val--in' : summary.net < 0 ? 'rep-val--out' : ''}">${formatMoney(summary.net, { showSign: true, sep: s })}</span>
        </div>
        ${
          showInit
            ? `<div class="rep-table__row">
                <span>${S.report.initialBalance}</span>
                <span>${formatMoney(summary.initialBalance, { sep: s })}</span>
              </div>`
            : ''
        }
        <div class="rep-table__row rep-table__row--strong">
          <span>${S.report.finalBalance}</span>
          <span class="${summary.finalBalance > 0 ? 'rep-val--in' : summary.finalBalance < 0 ? 'rep-val--out' : ''}">${formatMoney(summary.finalBalance, { sep: s })}</span>
        </div>
      </section>
      ${renderCategoryBreakdown(state.allBookTxs)}
    `;
  }

  function renderBalanceView() {
    const s = sep();
    const yp = getYearPeriod(state.year, yearStartMonth(), monthStartDay());
    const series = buildBalanceChangeSeries(state.allBookTxs, yp.months, state.initialBalance);
    return `
      ${renderPeriodBar()}
      <section class="rep-card">
        ${renderBalanceLineSvg({ months: series.months })}
      </section>
      <section class="rep-table">
        ${series.months
          .map((m) => {
            if (!m.hasData || m.balance === null) {
              return `
                <div class="rep-table__row">
                  <span>${m.title}</span>
                  <span class="rep-val--dim">${S.report.emptyValue}</span>
                </div>
              `;
            }
            const cls = m.balance > 0 ? 'rep-val--in' : m.balance < 0 ? 'rep-val--out' : '';
            return `
              <div class="rep-table__row">
                <span>${m.title}</span>
                <span class="${cls}">${formatMoney(m.balance, { sep: s })}</span>
              </div>
            `;
          })
          .join('')}
      </section>
    `;
  }

  function render() {
    if (destroyed || !state.settings) return;
    syncUrl();

    if (state.detailCatId && (state.view === 'monthly' || state.view === 'yearly' || state.view === 'allTime')) {
      renderCategoryDetail();
      return;
    }

    let body = '';
    if (state.view === 'monthly' || state.view === 'yearly') {
      const summary = summarizeTransactions(state.periodTxs);
      body = `
        ${renderPeriodBar()}
        ${renderSummaryCard(summary)}
        ${renderCategoryBreakdown(state.periodTxs)}
      `;
    } else if (state.view === 'annualBars') {
      body = renderAnnualBarsView();
    } else if (state.view === 'allTime') {
      body = renderAllTimeView();
    } else if (state.view === 'balance') {
      body = renderBalanceView();
    }

    const isMonthlyOrYearly = state.view === 'monthly' || state.view === 'yearly';
    wrap.innerHTML = `
      <div class="seg" role="tablist" aria-label="${S.tabs.baocao}">
        <button type="button" role="tab" class="seg__btn ${state.view === 'monthly' ? 'seg__btn--active' : ''}" aria-selected="${state.view === 'monthly'}" data-rep-view="monthly">${S.report.monthly}</button>
        <button type="button" role="tab" class="seg__btn ${state.view === 'yearly' ? 'seg__btn--active' : ''}" aria-selected="${state.view === 'yearly'}" data-rep-view="yearly">${S.report.yearly}</button>
      </div>
      <div class="rep-pills" role="navigation" aria-label="${S.report.moreGroupTitle}">
        <button type="button" class="rep-pill ${isMonthlyOrYearly ? '' : ''}${state.view === 'annualBars' ? 'rep-pill--active' : ''}" data-rep-view="annualBars">${S.report.annualBars}</button>
        <button type="button" class="rep-pill ${state.view === 'allTime' ? 'rep-pill--active' : ''}" data-rep-view="allTime">${S.report.allTime}</button>
        <button type="button" class="rep-pill ${state.view === 'balance' ? 'rep-pill--active' : ''}" data-rep-view="balance">${S.report.balanceChange}</button>
      </div>
      ${body}
    `;

    bindEvents();
  }

  function bindEvents() {
    wrap.querySelectorAll('[data-rep-view]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextView = btn.dataset.repView;
        if (!VALID_VIEWS.includes(nextView) || nextView === state.view) return;
        state.view = nextView;
        state.detailCatId = null;
        await loadData();
        render();
      });
    });

    wrap.querySelectorAll('[data-rep-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.kind = btn.dataset.repKind === 'in' ? 'in' : 'out';
        render();
      });
    });

    wrap.querySelectorAll('[data-rep-metric]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.barMetric = btn.dataset.repMetric;
        render();
      });
    });

    const prevBtn = wrap.querySelector('[data-rep="prev"]');
    if (prevBtn) {
      prevBtn.addEventListener('click', async () => {
        if (state.view === 'monthly') {
          const next = shiftMonth(state.year, state.month, -1);
          state.year = next.year;
          state.month = next.month;
        } else {
          state.year -= 1;
        }
        await loadData();
        render();
      });
    }

    const nextBtn = wrap.querySelector('[data-rep="next"]');
    if (nextBtn) {
      nextBtn.addEventListener('click', async () => {
        if (state.view === 'monthly') {
          const next = shiftMonth(state.year, state.month, 1);
          state.year = next.year;
          state.month = next.month;
        } else {
          state.year += 1;
        }
        await loadData();
        render();
      });
    }

    const pickMonthBtn = wrap.querySelector('[data-rep="pick-month"]');
    if (pickMonthBtn) {
      pickMonthBtn.addEventListener('click', async () => {
        const picked = await openMonthPicker({ year: state.year, month: state.month });
        if (!picked || destroyed) return;
        state.year = picked.year;
        state.month = picked.month;
        await loadData();
        render();
      });
    }

    wrap.querySelectorAll('[data-rep-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.detailCatId = btn.dataset.repCat;
        render();
        root.scrollTop = 0;
      });
    });

    const backBtn = wrap.querySelector('[data-rep="close-detail"]');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        state.detailCatId = null;
        render();
      });
    }

    wrap.querySelectorAll('[data-edit-tx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate('nhap', {
          edit: btn.dataset.editTx,
          returnHash: currentHash(),
        });
      });
    });
  }

  async function init() {
    const [bookId, settings] = await Promise.all([getActiveBookId(), getAllSettings()]);
    if (destroyed) return;

    state.bookId = bookId;
    state.settings = settings;
    state.initialBalance = await getInitialBalance(bookId);
    const cats = await getCategories(bookId);
    if (destroyed) return;
    state.categoriesById = new Map(cats.map((c) => [c.id, c]));

    const todayKey = getDefaultDate(new Date(), settings.dayCutoff);
    const curPeriod = getPeriodForDate(todayKey, monthStartDay());
    const curYear = getYearForDate(todayKey, yearStartMonth(), monthStartDay());

    const pView = params?.get('view');
    state.view = VALID_VIEWS.includes(pView) ? pView : 'monthly';
    state.kind = params?.get('kind') === 'in' ? 'in' : 'out';
    const pMetric = params?.get('metric');
    if (pMetric === 'expense' || pMetric === 'income' || pMetric === 'net') state.barMetric = pMetric;
    const pY = Number(params?.get('y'));
    const pM = Number(params?.get('m'));
    state.year = Number.isInteger(pY) && pY >= 1970 && pY <= 2100
      ? pY
      : state.view === 'monthly'
        ? curPeriod.year
        : curYear;
    state.month = Number.isInteger(pM) && pM >= 1 && pM <= 12 ? pM : curPeriod.month;
    state.detailCatId = params?.get('cat') || null;

    await loadData();
    render();
  }

  init();

  return () => {
    destroyed = true;
  };
}
