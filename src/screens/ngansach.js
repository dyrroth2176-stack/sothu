// Màn hình Ngân sách & Cài đặt ngân sách (Mốc 4: mục 4.4 đặc tả).
import { S } from '../lib/strings.js';
import {
  getActiveBookId,
  getAllSettings,
  getBudgetsForMonth,
  getCategories,
  getTransactionsByDateRange,
  saveBudgetsForMonth,
  setSetting,
} from '../lib/db.js';
import {
  formatMonthPeriodLabel,
  getDefaultDate,
  getMonthPeriod,
  getPeriodForDate,
  shiftMonth,
} from '../lib/dates.js';
import { formatMoney, formatNumber } from '../lib/money.js';
import { computeBudgetProgress } from '../lib/budgets.js';
import { formatPercent } from '../lib/reports.js';
import { renderIconSvg } from '../ui/icons.js';
import { openMonthPicker } from '../ui/monthpicker.js';
import { createCalculatorPad } from '../ui/calc.js';
import { showToast } from '../ui/toast.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatYM(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function renderNgansach(root) {
  let destroyed = false;

  const state = {
    bookId: null,
    settings: null,
    year: 2026,
    month: 1,
    categories: [],
    transactions: [],
    budgets: { total: null, byCat: {}, inheritedFrom: null },
    mode: 'view', // 'view' | 'edit'
    draftTotal: null,
    draftByCat: {},
    draftIncludeUnset: true,
    activeField: null, // 'total' | catId
    dirty: false,
  };

  root.innerHTML = `<div class="ngansach" id="ngansach-screen"></div>`;
  const wrap = root.querySelector('#ngansach-screen');

  const topbarActions = document.getElementById('topbar-actions');
  let settingsBtn = null;
  if (topbarActions) {
    settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'topbar__action';
    settingsBtn.id = 'btn-budget-settings';
    settingsBtn.setAttribute('aria-label', S.budget.editBtn);
    settingsBtn.innerHTML = renderIconSvg('sliders', 22);
    settingsBtn.addEventListener('click', () => {
      if (state.mode === 'view') enterEditMode();
      else exitEditMode();
    });
    topbarActions.innerHTML = '';
    topbarActions.appendChild(settingsBtn);
  }

  let calcPad = null;

  function sep() {
    return state.settings?.currencySeparator || '.';
  }
  function monthStartDay() {
    return state.settings?.monthStartDay || 1;
  }

  function syncDirty() {
    if (state.mode === 'edit' && state.dirty) wrap.setAttribute('data-dirty', 'true');
    else wrap.removeAttribute('data-dirty');
  }

  async function loadMonth(year, month) {
    state.year = year;
    state.month = month;
    const ym = formatYM(year, month);
    const period = getMonthPeriod(year, month, monthStartDay());
    const [txs, budgets] = await Promise.all([
      getTransactionsByDateRange(state.bookId, period.start, period.end),
      getBudgetsForMonth(state.bookId, ym),
    ]);
    if (destroyed) return;
    state.transactions = txs;
    state.budgets = budgets;
    if (state.mode === 'edit') {
      state.draftTotal = budgets.total;
      state.draftByCat = { ...budgets.byCat };
      state.draftIncludeUnset = state.settings.budgetIncludeUnset !== false;
      state.dirty = false;
      state.activeField = null;
      calcPad?.hide();
    }
    render();
  }

  function enterEditMode() {
    state.mode = 'edit';
    state.draftTotal = state.budgets.total;
    state.draftByCat = { ...state.budgets.byCat };
    state.draftIncludeUnset = state.settings.budgetIncludeUnset !== false;
    state.dirty = false;
    state.activeField = null;
    render();
  }

  function exitEditMode() {
    state.mode = 'view';
    state.activeField = null;
    state.dirty = false;
    calcPad?.hide();
    syncDirty();
    render();
  }

  function sumDraftCategories() {
    return Object.values(state.draftByCat).reduce((acc, v) => acc + (v > 0 ? v : 0), 0);
  }

  function renderPeriodBar() {
    const label = formatMonthPeriodLabel(state.year, state.month, monthStartDay());
    return `
      <section class="cal-bar">
        <button type="button" class="cal-bar__step" data-bg="prev" aria-label="${S.calendar.prevMonth}">‹</button>
        <button type="button" class="cal-bar__label" data-bg="pick-month" aria-label="${S.calendar.pickMonth}">
          <span>${label}</span>
          <span class="cal-bar__icon">${renderIconSvg('calendar', 18)}</span>
        </button>
        <button type="button" class="cal-bar__step" data-bg="next" aria-label="${S.calendar.nextMonth}">›</button>
      </section>
    `;
  }

  function renderView() {
    const s = sep();
    const prog = computeBudgetProgress({
      categories: state.categories,
      transactions: state.transactions,
      budgets: state.budgets,
      includeUnset: state.settings.budgetIncludeUnset !== false,
    });

    const totalBarPct = prog.totalBudget ? Math.min(100, Math.max(0, prog.totalPercent)) : 0;
    const remCls =
      prog.totalRemaining !== null && prog.totalRemaining < 0 ? 'bg-val--over' : '';

    wrap.classList.remove('ngansach--calc-open');
    wrap.innerHTML = `
      ${renderPeriodBar()}
      ${
        state.budgets.inheritedFrom
          ? `<p class="bg-inherit">${S.budget.inheritedHint(state.budgets.inheritedFrom)}</p>`
          : ''
      }

      <section class="bg-total-card ${prog.isOver ? 'bg-card--over' : ''}">
        <div class="bg-total-card__head">
          <span class="bg-total-card__title">${S.budget.totalBudget}</span>
          <button type="button" class="bg-edit-chip" data-bg="open-edit">${S.budget.editBtn}</button>
        </div>
        <div class="bg-total-card__rem-row">
          <span class="bg-rem-label">${S.budget.remaining}: <strong class="${remCls}">${
            prog.totalRemaining !== null ? formatMoney(prog.totalRemaining, { sep: s }) : S.budget.unset
          }</strong></span>
          <span class="bg-pct ${prog.isOver ? 'bg-val--over' : ''}">${
            prog.totalBudget !== null ? formatPercent(prog.totalPercent) : '0,0%'
          }</span>
        </div>
        <div class="bg-bar">
          <div class="bg-bar__fill ${prog.isOver ? 'bg-bar__fill--over' : ''}" style="width:${totalBarPct}%"></div>
        </div>
        <div class="bg-meta-row">
          <span>${S.budget.budgetLabel}: <strong>${
            prog.totalBudget !== null ? formatMoney(prog.totalBudget, { sep: s }) : S.budget.unset
          }</strong></span>
          <span>${S.budget.spent}: <strong class="${prog.isOver ? 'bg-val--over' : ''}">${formatMoney(prog.totalSpent, { sep: s })}</strong></span>
        </div>
      </section>

      <section class="bg-cat-list">
        ${prog.items
          .map((item) => {
            const fillPct = item.budgetAmount ? Math.min(100, Math.max(0, item.percent)) : 0;
            const itemRemCls = item.remaining !== null && item.remaining < 0 ? 'bg-val--over' : '';
            return `
              <div class="bg-cat-card ${item.isOver ? 'bg-card--over' : ''}" data-bg-cat="${item.catId}">
                <div class="bg-cat-card__top">
                  <span class="tx-row__icon" style="color:${item.color}">${renderIconSvg(item.icon, 20)}</span>
                  <span class="bg-cat-card__name">${escapeHtml(item.name)}</span>
                  <span class="bg-pct ${item.isOver ? 'bg-val--over' : ''}">${
                    item.budgetAmount !== null ? formatPercent(item.percent) : S.budget.unset
                  }</span>
                </div>
                <div class="bg-bar bg-bar--sm">
                  <div class="bg-bar__fill ${item.isOver ? 'bg-bar__fill--over' : ''}" style="width:${fillPct}%"></div>
                </div>
                <div class="bg-meta-row">
                  <span>${S.budget.budgetLabel}: ${
                    item.budgetAmount !== null ? formatMoney(item.budgetAmount, { sep: s }) : S.budget.unset
                  }</span>
                  <span>${S.budget.spent}: ${formatMoney(item.spent, { sep: s })}</span>
                  <span class="${itemRemCls}">${
                    item.remaining !== null ? `${S.budget.remaining}: ${formatMoney(item.remaining, { sep: s })}` : ''
                  }</span>
                </div>
              </div>
            `;
          })
          .join('')}
      </section>
    `;

    bindCommonEvents();
    wrap.querySelector('[data-bg="open-edit"]').addEventListener('click', enterEditMode);
  }

  function renderEdit() {
    const s = sep();
    const sumCats = sumDraftCategories();
    wrap.classList.toggle('ngansach--calc-open', Boolean(calcPad?.isOpen()));

    wrap.innerHTML = `
      <div class="rep-detail-head">
        <button type="button" class="rep-back" data-bg="cancel-edit">‹ ${S.report.back}</button>
        <span class="rep-detail-head__title">${S.budget.settingsTitle}</span>
        <button type="button" class="btn btn--primary bg-save-sm" data-bg="save">${S.budget.save}</button>
      </div>
      ${renderPeriodBar()}

      <section class="bg-edit-group">
        <button type="button" class="bg-edit-row ${state.activeField === 'total' ? 'bg-edit-row--active' : ''}" data-bg-field="total">
          <span class="bg-edit-row__label">${S.budget.totalBudget}</span>
          <span class="bg-edit-row__val" data-bg-val="total">${
            state.draftTotal > 0 ? formatMoney(state.draftTotal, { sep: s }) : S.budget.unset
          }</span>
        </button>
      </section>

      <div class="bg-sum-line">
        ${S.budget.sumByCategory}: <strong data-bg-sum-cats>${formatMoney(sumCats, { sep: s })}</strong>
      </div>

      <section class="bg-edit-group">
        ${state.categories
          .map((cat) => {
            const val = state.draftByCat[cat.id] || 0;
            const active = state.activeField === cat.id;
            return `
              <button type="button" class="bg-edit-row ${active ? 'bg-edit-row--active' : ''}" data-bg-field="${cat.id}">
                <span class="bg-edit-row__cat">
                  <span class="tx-row__icon" style="color:${cat.color}">${renderIconSvg(cat.icon, 20)}</span>
                  <span class="bg-edit-row__label">${escapeHtml(cat.name)}</span>
                </span>
                <span class="bg-edit-row__val" data-bg-val="${cat.id}">${
                  val > 0 ? formatMoney(val, { sep: s }) : S.budget.unset
                }</span>
              </button>
            `;
          })
          .join('')}
      </section>

      <section class="bg-toggle-card">
        <label class="bg-toggle-row">
          <span>${S.budget.includeUnset}</span>
          <input type="checkbox" id="bg-include-unset" ${state.draftIncludeUnset ? 'checked' : ''} />
        </label>
        <p class="bg-toggle-hint">${state.draftIncludeUnset ? S.budget.includeUnsetOn : S.budget.includeUnsetOff}</p>
      </section>

      <button type="button" class="btn btn--primary" data-bg="save-bottom">${S.budget.save}</button>
    `;

    bindCommonEvents();
    wrap.querySelector('[data-bg="cancel-edit"]').addEventListener('click', exitEditMode);
    wrap.querySelector('[data-bg="save"]').addEventListener('click', handleSave);
    wrap.querySelector('[data-bg="save-bottom"]').addEventListener('click', handleSave);

    wrap.querySelector('#bg-include-unset').addEventListener('change', (e) => {
      state.draftIncludeUnset = e.target.checked;
      state.dirty = true;
      syncDirty();
      const hint = wrap.querySelector('.bg-toggle-hint');
      if (hint) hint.textContent = state.draftIncludeUnset ? S.budget.includeUnsetOn : S.budget.includeUnsetOff;
    });

    wrap.querySelectorAll('[data-bg-field]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.bgField;
        state.activeField = field;
        const curVal = field === 'total' ? state.draftTotal || 0 : state.draftByCat[field] || 0;
        calcPad.setValue(curVal);
        calcPad.show();
        wrap.classList.add('ngansach--calc-open');
        wrap.querySelectorAll('[data-bg-field]').forEach((el) => {
          el.classList.toggle('bg-edit-row--active', el.dataset.bgField === field);
        });
      });
    });
  }

  function bindCommonEvents() {
    wrap.querySelector('[data-bg="prev"]').addEventListener('click', () => {
      const next = shiftMonth(state.year, state.month, -1);
      loadMonth(next.year, next.month);
    });
    wrap.querySelector('[data-bg="next"]').addEventListener('click', () => {
      const next = shiftMonth(state.year, state.month, 1);
      loadMonth(next.year, next.month);
    });
    wrap.querySelector('[data-bg="pick-month"]').addEventListener('click', async () => {
      calcPad?.hide();
      const picked = await openMonthPicker({ year: state.year, month: state.month });
      if (picked && !destroyed) loadMonth(picked.year, picked.month);
    });
  }

  async function handleSave() {
    calcPad?.hide();
    const ym = formatYM(state.year, state.month);
    await saveBudgetsForMonth(state.bookId, ym, {
      total: state.draftTotal > 0 ? state.draftTotal : null,
      byCat: state.draftByCat,
    });
    await setSetting('budgetIncludeUnset', state.draftIncludeUnset);
    state.settings.budgetIncludeUnset = state.draftIncludeUnset;
    state.dirty = false;
    state.mode = 'view';
    syncDirty();
    await loadMonth(state.year, state.month);
    showToast(S.budget.saved);
  }

  function render() {
    if (destroyed || !state.settings) return;
    syncDirty();
    if (state.mode === 'edit') renderEdit();
    else renderView();
  }

  async function init() {
    const [bookId, settings] = await Promise.all([getActiveBookId(), getAllSettings()]);
    if (destroyed) return;
    state.bookId = bookId;
    state.settings = settings;
    state.categories = await getCategories(bookId, 'out');
    if (destroyed) return;

    calcPad = createCalculatorPad({
      sep: sep(),
      onChange({ amount }) {
        if (!state.activeField) return;
        state.dirty = true;
        syncDirty();
        if (state.activeField === 'total') {
          state.draftTotal = amount > 0 ? amount : null;
        } else if (amount > 0) {
          state.draftByCat[state.activeField] = amount;
        } else {
          delete state.draftByCat[state.activeField];
        }
        const valEl = wrap.querySelector(`[data-bg-val="${state.activeField}"]`);
        if (valEl) {
          valEl.textContent = amount > 0 ? formatMoney(amount, { sep: sep() }) : S.budget.unset;
        }
        const sumEl = wrap.querySelector('[data-bg-sum-cats]');
        if (sumEl) sumEl.textContent = formatMoney(sumDraftCategories(), { sep: sep() });
      },
      onError(msg) {
        showToast(msg);
      },
      onClose() {
        state.activeField = null;
        wrap.classList.remove('ngansach--calc-open');
        wrap.querySelectorAll('[data-bg-field]').forEach((el) => el.classList.remove('bg-edit-row--active'));
      },
    });
    // Đổi nút đóng trên bàn phím thành "Hoàn thành" giống ảnh tham chiếu 105238
    const closeBtn = calcPad.el.querySelector('[data-calc-close]');
    if (closeBtn) {
      closeBtn.textContent = S.budget.done;
      closeBtn.classList.add('calc-pad__done');
    }
    root.appendChild(calcPad.el);

    const todayKey = getDefaultDate(new Date(), settings.dayCutoff);
    const cur = getPeriodForDate(todayKey, monthStartDay());
    await loadMonth(cur.year, cur.month);
  }

  init();

  return () => {
    destroyed = true;
    calcPad?.el.remove();
    if (topbarActions && settingsBtn && topbarActions.contains(settingsBtn)) {
      settingsBtn.remove();
    }
  };
}
