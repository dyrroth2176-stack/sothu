// Màn hình Mục tiêu tiết kiệm, Quỹ riêng & Thống kê bổ sung (Mốc 7: mục 5.2–5.4).
import { S } from '../lib/strings.js';
import {
  contributeToFund,
  deleteFund,
  getActiveBookId,
  getAllSettings,
  getCategories,
  getTransactionsByDateRange,
  listFunds,
  saveFund,
  setSetting,
} from '../lib/db.js';
import {
  formatDateDMY,
  getDefaultDate,
  getMonthPeriod,
  getPeriodForDate,
} from '../lib/dates.js';
import { formatCompactMoney, formatMoney, formatNumber, parseMoney } from '../lib/money.js';
import {
  computeDailyGoalProgress,
  computeFundProgress,
  computeMonthlyGoalAndStats,
  findWorkCategoryIds,
} from '../lib/goals.js';
import { formatPercent } from '../lib/reports.js';
import { confirmDialog, openModal } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function promptAmountModal(title, initial = '') {
  return new Promise((resolve) => {
    const html = `
      <h2 class="modal__title">${escapeHtml(title)}</h2>
      <input id="amt-prompt" class="dp__manual-input" type="text" inputmode="numeric" placeholder="0" value="${escapeHtml(initial)}" autocomplete="off" />
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-action="cancel">${S.common.cancel}</button>
        <button type="button" class="btn btn--primary" data-action="ok">${S.common.ok}</button>
      </div>
    `;
    const { dialog, close } = openModal({
      ariaLabel: title,
      content: html,
      onClose: (v) => resolve(v),
    });
    const inp = dialog.querySelector('#amt-prompt');
    inp.focus();
    inp.select();
    const submit = () => close(parseMoney(inp.value));
    dialog.querySelector('[data-action="cancel"]').addEventListener('click', () => close(null));
    dialog.querySelector('[data-action="ok"]').addEventListener('click', submit);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  });
}

export function renderMuctieu(root) {
  let destroyed = false;

  const state = {
    bookId: null,
    settings: null,
    todayKey: '',
    period: null,
    workCatIds: new Set(),
    transactions: [],
    funds: [],
  };

  root.innerHTML = `<div class="muctieu" id="muctieu-screen"></div>`;
  const wrap = root.querySelector('#muctieu-screen');

  function sep() {
    return state.settings?.currencySeparator || '.';
  }

  async function loadAll() {
    const [bookId, settings] = await Promise.all([getActiveBookId(), getAllSettings()]);
    if (destroyed) return;
    state.bookId = bookId;
    state.settings = settings;
    state.todayKey = getDefaultDate(new Date(), settings.dayCutoff);
    const cur = getPeriodForDate(state.todayKey, settings.monthStartDay || 1);
    state.period = getMonthPeriod(cur.year, cur.month, settings.monthStartDay || 1);

    const [cats, txs, funds] = await Promise.all([
      getCategories(bookId),
      getTransactionsByDateRange(bookId, state.period.start, state.period.end),
      listFunds(bookId),
    ]);
    if (destroyed) return;

    state.workCatIds = findWorkCategoryIds(cats);
    state.transactions = txs;
    state.funds = funds;
    render();
  }

  function openFundFormModal(fund = null) {
    const html = `
      <h2 class="modal__title">${fund ? S.goals.fundsTitle : S.goals.addFundBtn}</h2>
      <div class="fund-modal-fields">
        <label>
          <span>${S.goals.fundNameLabel}</span>
          <input id="fm-name" class="dp__manual-input" type="text" placeholder="${S.goals.fundNamePlaceholder}" value="${escapeHtml(fund?.name || '')}" />
        </label>
        <label>
          <span>${S.goals.fundTargetLabel}</span>
          <input id="fm-target" class="dp__manual-input" type="text" inputmode="numeric" placeholder="0" value="${fund?.target ? formatNumber(fund.target, sep()) : ''}" />
        </label>
        <label>
          <span>${S.goals.fundDeadlineLabel}</span>
          <input id="fm-deadline" class="dp__manual-input" type="date" value="${fund?.deadline || ''}" />
        </label>
      </div>
      <div class="modal__actions">
        ${fund ? `<button type="button" class="btn btn--danger" data-fm="delete">${S.common.delete}</button>` : ''}
        <button type="button" class="btn btn--ghost" data-fm="cancel">${S.common.cancel}</button>
        <button type="button" class="btn btn--primary" data-fm="save">${S.goals.fundSave}</button>
      </div>
    `;
    const { dialog, close } = openModal({ ariaLabel: S.goals.addFundBtn, content: html });
    dialog.querySelector('#fm-name').focus();

    dialog.querySelector('[data-fm="cancel"]').addEventListener('click', () => close());
    dialog.querySelector('[data-fm="save"]').addEventListener('click', async () => {
      const name = dialog.querySelector('#fm-name').value.trim();
      const target = parseMoney(dialog.querySelector('#fm-target').value);
      const deadline = dialog.querySelector('#fm-deadline').value || null;
      if (!name || target <= 0) {
        showToast(S.input.invalidAmount);
        return;
      }
      await saveFund({ id: fund?.id, bookId: state.bookId, name, target, deadline });
      close();
      showToast(S.settings.saved);
      await loadAll();
    });

    dialog.querySelector('[data-fm="delete"]')?.addEventListener('click', async () => {
      close();
      const ok = await confirmDialog({
        title: S.goals.fundConfirmDeleteTitle,
        message: S.goals.fundConfirmDeleteBody(fund.name),
        confirmText: S.common.delete,
        cancelText: S.common.cancel,
        danger: true,
      });
      if (!ok || destroyed) return;
      await deleteFund(fund.id);
      showToast(S.input.deleted);
      await loadAll();
    });
  }

  function render() {
    if (destroyed || !state.settings) return;
    const s = sep();
    const st = state.settings;
    const dailyGoal = Number(st.dailyGoal) || 300000;
    const mode = st.dailyGoalMode || 'work';
    const presets = Array.isArray(st.quickWorkPresets) && st.quickWorkPresets.length >= 2
      ? st.quickWorkPresets
      : [50000, 100000];

    const daily = computeDailyGoalProgress({
      transactions: state.transactions,
      workCatIds: state.workCatIds,
      dateKey: state.todayKey,
      dailyGoal,
      mode,
    });
    const monthly = computeMonthlyGoalAndStats({
      transactions: state.transactions,
      workCatIds: state.workCatIds,
      periodStart: state.period.start,
      periodEnd: state.period.end,
      todayKey: state.todayKey,
      dailyGoal,
      mode,
    });

    const maxWdAvg = Math.max(1, ...monthly.avgByWeekday.map((w) => w.avg));

    wrap.innerHTML = `
      <div class="dm-top-back">
        <a class="rep-back" href="#kehoach" style="text-decoration:none;display:inline-flex;align-items:center">‹ ${S.tabs.kehoach}</a>
        <span class="dm-hint">${formatDateDMY(state.todayKey)}</span>
      </div>

      <section class="goal-card">
        <div class="goal-card__head">
          <span class="goal-card__title">${S.goals.todayCardTitle}</span>
          <strong class="goal-card__pct">${formatPercent(daily.percent)}</strong>
        </div>
        <div class="goal-card__sub">${S.goals.todaySummary(formatCompactMoney(daily.achieved), formatCompactMoney(daily.target))}</div>
        <div class="bg-bar"><div class="bg-bar__fill" style="width:${Math.min(100, daily.percent)}%"></div></div>
        <div class="bg-meta-row">
          <span>${S.goals.todayIncome}: <strong class="rep-val--in">${formatMoney(daily.todayIncome, { sep: s })}</strong></span>
          <span>${S.goals.todayExpense}: <strong class="rep-val--out">${formatMoney(daily.todayExpense, { sep: s })}</strong></span>
        </div>
      </section>

      <section class="goal-card">
        <div class="goal-card__head">
          <span class="goal-card__title">${S.goals.monthlyTitle}</span>
          <strong class="goal-card__pct">${formatPercent(monthly.percent)}</strong>
        </div>
        <div class="bg-bar"><div class="bg-bar__fill" style="width:${Math.min(100, monthly.percent)}%"></div></div>
        <div class="bg-meta-row">
          <span>${S.goals.collected}: <strong>${formatMoney(monthly.collected, { sep: s })}</strong></span>
          <span>${S.goals.missing}: <strong>${formatMoney(monthly.remaining, { sep: s })}</strong></span>
        </div>
        <div class="goal-forecast">${S.goals.forecast(formatMoney(monthly.forecast, { sep: s }))}</div>
      </section>

      <section class="group">
        <h2 class="group__title">${S.goals.dailyGoalLabel}</h2>
        <button type="button" class="row row--link" data-gl="edit-daily-goal">
          <span>${S.goals.dailyGoalLabel}</span>
          <span class="row__value">${formatMoney(dailyGoal, { sep: s })}</span>
        </button>
        <div class="row">
          <label for="gl-mode">${S.goals.dailyGoalModeLabel}</label>
          <select id="gl-mode" class="set-select">
            <option value="work" ${mode === 'work' ? 'selected' : ''}>${S.goals.modeWork}</option>
            <option value="income" ${mode === 'income' ? 'selected' : ''}>${S.goals.modeIncome}</option>
            <option value="net" ${mode === 'net' ? 'selected' : ''}>${S.goals.modeNet}</option>
            <option value="work_net" ${mode === 'work_net' ? 'selected' : ''}>${S.goals.modeWorkNet}</option>
          </select>
        </div>
        <div class="row">
          <label for="gl-cutoff">${S.goals.dayCutoffLabel}</label>
          <input id="gl-cutoff" class="set-time" type="time" value="${st.dayCutoff || '05:00'}" />
        </div>
        <p class="hint" style="padding-top:6px">${S.goals.dayCutoffHint}</p>
        <div class="row">
          <span>${S.goals.quickPresetsLabel}</span>
          <div class="goal-presets-edit">
            <button type="button" class="mini-btn" data-gl-preset="0">+${formatCompactMoney(presets[0])}</button>
            <button type="button" class="mini-btn" data-gl-preset="1">+${formatCompactMoney(presets[1])}</button>
          </div>
        </div>
      </section>

      <section class="funds-section">
        <div class="funds-section__head">
          <h2 class="recent__title">${S.goals.fundsTitle}</h2>
          <button type="button" class="bg-edit-chip" data-gl="add-fund">+ ${S.goals.addFundBtn}</button>
        </div>
        ${
          state.funds.length === 0
            ? `<p class="cal-day__empty">${S.goals.fundsEmpty}</p>`
            : state.funds
                .map((fund) => {
                  const prog = computeFundProgress(fund, state.todayKey);
                  return `
                    <div class="goal-card">
                      <div class="goal-card__head">
                        <button type="button" class="fund-name-btn" data-fund-edit="${fund.id}">${escapeHtml(fund.name)}</button>
                        <strong class="goal-card__pct">${formatPercent(prog.percent)}</strong>
                      </div>
                      <div class="bg-bar bg-bar--sm"><div class="bg-bar__fill" style="width:${Math.min(100, prog.percent)}%"></div></div>
                      <div class="bg-meta-row">
                        <span>${formatMoney(prog.saved, { sep: s })} / ${formatMoney(prog.target, { sep: s })}</span>
                        ${prog.daysLeft !== null ? `<span>${S.goals.fundDaysLeft(prog.daysLeft)}</span>` : ''}
                      </div>
                      <div class="fund-foot">
                        <span class="fund-suggest">${prog.suggestedPerDay !== null ? S.goals.fundSuggestPerDay(formatMoney(prog.suggestedPerDay, { sep: s })) : ''}</span>
                        <button type="button" class="bg-edit-chip" data-fund-deposit="${fund.id}">${S.goals.fundDepositBtn}</button>
                      </div>
                    </div>
                  `;
                })
                .join('')
        }
      </section>

      <section class="goal-card">
        <h2 class="goal-card__title" style="margin:0">${S.goals.statsTitle}</h2>
        <div class="stat-kpis">
          <div class="stat-kpi">
            <span class="stat-kpi__label">${S.goals.bestDayLabel}</span>
            <strong class="stat-kpi__val rep-val--in">${
              monthly.bestDay ? `${formatMoney(monthly.bestDay.amount, { sep: s })} (${formatDateDMY(monthly.bestDay.date).slice(0, 5)})` : '--'
            }</strong>
          </div>
          <div class="stat-kpi">
            <span class="stat-kpi__label">${S.goals.daysMetGoalLabel}</span>
            <strong class="stat-kpi__val">${monthly.daysMetGoal} / ${monthly.elapsedDays}</strong>
          </div>
        </div>
        <h3 class="stat-sub">${S.goals.avgWeekdayTitle}</h3>
        <div class="wd-bars">
          ${monthly.avgByWeekday
            .map((w) => {
              const pct = w.avg > 0 ? Math.max(4, Math.round((w.avg / maxWdAvg) * 100)) : 0;
              return `
                <div class="wd-bar-row">
                  <span class="wd-bar-row__label">${S.weekdaysShort[w.weekday]}</span>
                  <div class="wd-bar-row__track"><div class="wd-bar-row__fill" style="width:${pct}%"></div></div>
                  <span class="wd-bar-row__val">${w.avg > 0 ? formatCompactMoney(w.avg) : '--'}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    `;

    wrap.querySelector('[data-gl="edit-daily-goal"]').addEventListener('click', async () => {
      const val = await promptAmountModal(S.goals.dailyGoalLabel, formatNumber(dailyGoal, s));
      if (!val || val <= 0) return;
      await setSetting('dailyGoal', val);
      showToast(S.settings.saved);
      await loadAll();
    });

    wrap.querySelector('#gl-mode').addEventListener('change', async (e) => {
      await setSetting('dailyGoalMode', e.target.value);
      showToast(S.settings.saved);
      await loadAll();
    });

    wrap.querySelector('#gl-cutoff').addEventListener('change', async (e) => {
      await setSetting('dayCutoff', e.target.value || '05:00');
      showToast(S.settings.saved);
      await loadAll();
    });

    wrap.querySelectorAll('[data-gl-preset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.glPreset);
        const val = await promptAmountModal(S.goals.quickPresetsLabel, formatNumber(presets[idx], s));
        if (!val || val <= 0) return;
        const next = [...presets];
        next[idx] = val;
        await setSetting('quickWorkPresets', next);
        showToast(S.settings.saved);
        await loadAll();
      });
    });

    wrap.querySelector('[data-gl="add-fund"]').addEventListener('click', () => openFundFormModal(null));
    wrap.querySelectorAll('[data-fund-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = state.funds.find((f) => f.id === btn.dataset.fundEdit);
        if (found) openFundFormModal(found);
      });
    });

    wrap.querySelectorAll('[data-fund-deposit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const fund = state.funds.find((f) => f.id === btn.dataset.fundDeposit);
        if (!fund) return;
        const amt = await promptAmountModal(S.goals.fundDepositPrompt(fund.name));
        if (!amt || amt <= 0) return;
        await contributeToFund({
          bookId: state.bookId,
          fundId: fund.id,
          amount: amt,
          date: state.todayKey,
          note: fund.name,
        });
        showToast(S.goals.fundDeposited(formatMoney(amt, { sep: s }), fund.name));
        await loadAll();
      });
    });
  }

  loadAll();

  return () => {
    destroyed = true;
  };
}
