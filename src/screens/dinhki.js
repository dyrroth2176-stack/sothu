// Màn hình Chi phí cố định và thu nhập định kì (Mốc 5: mục 4.8 đặc tả).
import { S } from '../lib/strings.js';
import {
  deleteRecurring,
  getActiveBookId,
  getAllSettings,
  getCategories,
  listRecurring,
  listTransactionsByRecurring,
  processRecurringTransactions,
  saveRecurring,
} from '../lib/db.js';
import { formatDateDMY, formatShortDateWithWeekday, getDefaultDate, isValidDateKey } from '../lib/dates.js';
import { formatMoney, formatNumber, parseMoney } from '../lib/money.js';
import { renderIconSvg } from '../ui/icons.js';
import { confirmDialog } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';
import { navigate } from '../router.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderDinhki(root) {
  let destroyed = false;

  const state = {
    bookId: null,
    settings: null,
    todayKey: '',
    categoriesByKind: { out: [], in: [] },
    categoriesById: new Map(),
    items: [],
    mode: 'list', // 'list' | 'form'
    editing: null,
    generatedTxs: [],
    form: null,
    dirty: false,
  };

  root.innerHTML = `<div class="dinhki" id="dinhki-screen"></div>`;
  const wrap = root.querySelector('#dinhki-screen');

  const topbarActions = document.getElementById('topbar-actions');
  let addBtn = null;
  if (topbarActions) {
    addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'topbar__action';
    addBtn.id = 'btn-add-recurring';
    addBtn.setAttribute('aria-label', S.recurring.addBtn);
    addBtn.innerHTML = renderIconSvg('plus', 24);
    addBtn.addEventListener('click', () => openForm(null));
    topbarActions.innerHTML = '';
    topbarActions.appendChild(addBtn);
  }

  function sep() {
    return state.settings?.currencySeparator || '.';
  }

  function syncDirty() {
    if (state.mode === 'form' && state.dirty) wrap.setAttribute('data-dirty', 'true');
    else wrap.removeAttribute('data-dirty');
  }

  function ruleSummary(item) {
    if (item.rule?.freq === 'weekly') {
      const days = (item.rule.weekdays || []).map((w) => S.weekdaysShort[w]).join(', ');
      return S.recurring.everyWeekDays(days || 'T2');
    }
    return S.recurring.everyMonthDay(item.rule?.day || 1);
  }

  async function loadList() {
    state.items = await listRecurring(state.bookId);
    if (!destroyed) render();
  }

  async function openForm(item) {
    state.mode = 'form';
    state.editing = item;
    state.dirty = false;
    const defaultKind = item?.kind || 'out';
    const cats = state.categoriesByKind[defaultKind] || [];
    state.form = {
      name: item?.name || '',
      kind: defaultKind,
      amount: item?.amount || 0,
      catId: item?.catId || cats[0]?.id || '',
      note: item?.note || '',
      freq: item?.rule?.freq || 'monthly',
      day: item?.rule?.day || Number(state.todayKey.slice(8, 10)) || 1,
      weekdays: Array.isArray(item?.rule?.weekdays) ? [...item.rule.weekdays] : [1],
      start: item?.start || state.todayKey,
      end: item?.end || '',
    };
    state.generatedTxs = item ? await listTransactionsByRecurring(state.bookId, item.id) : [];
    render();
  }

  function renderList() {
    if (addBtn) addBtn.hidden = false;
    const s = sep();
    wrap.innerHTML = `
      <div class="dm-top-back">
        <a class="rep-back" href="#khac" style="text-decoration:none;display:inline-flex;align-items:center">‹ ${S.khac}</a>
        <button type="button" class="bg-edit-chip" data-dk="new">+ ${S.recurring.addBtn}</button>
      </div>
      ${
        state.items.length === 0
          ? `<p class="cal-day__empty">${S.recurring.empty}</p>`
          : `<div class="cal-day__card">
              ${state.items
                .map((item) => {
                  const cat = state.categoriesById.get(item.catId);
                  const isOut = item.kind === 'out';
                  return `
                    <button type="button" class="tx-row" data-dk-edit="${item.id}">
                      <span class="tx-row__icon" style="color:${cat?.color || 'var(--text-dim)'}">${renderIconSvg(cat?.icon || 'tag', 20)}</span>
                      <span class="tx-row__main">
                        <span class="tx-row__cat">${escapeHtml(item.name || cat?.name || S.input.unknownCategory)}</span>
                        <span class="tx-row__meta">${escapeHtml(ruleSummary(item))} · ${formatDateDMY(item.start)}</span>
                      </span>
                      <span class="tx-row__amount ${isOut ? 'tx-row__amount--out' : 'tx-row__amount--in'}">${formatMoney(isOut ? -item.amount : item.amount, { showSign: true, sep: s })}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>`
      }
    `;

    wrap.querySelector('[data-dk="new"]').addEventListener('click', () => openForm(null));
    wrap.querySelectorAll('[data-dk-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = state.items.find((i) => i.id === btn.dataset.dkEdit);
        if (found) openForm(found);
      });
    });
  }

  function renderForm() {
    if (addBtn) addBtn.hidden = true;
    const f = state.form;
    const cats = state.categoriesByKind[f.kind] || [];
    const s = sep();

    wrap.innerHTML = `
      <div class="rep-detail-head">
        <button type="button" class="rep-back" data-dk="cancel">‹ ${S.report.back}</button>
        <span class="rep-detail-head__title">${state.editing ? S.recurring.editTitle : S.recurring.createTitle}</span>
        <span></span>
      </div>

      <div class="seg" role="tablist">
        <button type="button" class="seg__btn ${f.kind === 'out' ? 'seg__btn--active seg__btn--out' : ''}" data-dk-kind="out">${S.input.expense}</button>
        <button type="button" class="seg__btn ${f.kind === 'in' ? 'seg__btn--active seg__btn--in' : ''}" data-dk-kind="in">${S.input.income}</button>
      </div>

      <section class="form-card">
        <div class="field">
          <label class="field__label" for="dk-name">${S.recurring.nameLabel}</label>
          <input id="dk-name" class="field__input" type="text" placeholder="${S.recurring.namePlaceholder}" value="${escapeHtml(f.name)}" />
        </div>
        <div class="field">
          <label class="field__label" for="dk-amount">${f.kind === 'out' ? S.input.amountExpense : S.input.amountIncome}</label>
          <input id="dk-amount" class="field__input" type="text" inputmode="numeric" placeholder="0" value="${f.amount > 0 ? formatNumber(f.amount, s) : ''}" />
        </div>
        <div class="field">
          <label class="field__label" for="dk-cat">${S.input.categoryLabel}</label>
          <select id="dk-cat" class="dk-select">
            ${cats.map((c) => `<option value="${c.id}" ${c.id === f.catId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="dk-freq">${S.recurring.freqLabel}</label>
          <select id="dk-freq" class="dk-select">
            <option value="monthly" ${f.freq === 'monthly' ? 'selected' : ''}>${S.recurring.freqMonthly}</option>
            <option value="weekly" ${f.freq === 'weekly' ? 'selected' : ''}>${S.recurring.freqWeekly}</option>
          </select>
        </div>
        ${
          f.freq === 'monthly'
            ? `<div class="field">
                <label class="field__label" for="dk-day">${S.recurring.dayOfMonth}</label>
                <input id="dk-day" class="field__input" type="number" min="1" max="31" value="${f.day}" />
              </div>`
            : `<div class="field field--stack">
                <span class="field__label">${S.recurring.weekdaysLabel}</span>
                <div class="dk-weekdays">
                  ${[1, 2, 3, 4, 5, 6, 0]
                    .map((w) => {
                      const on = f.weekdays.includes(w);
                      return `<button type="button" class="dk-wd-btn ${on ? 'dk-wd-btn--on' : ''}" data-dk-wd="${w}">${S.weekdaysShort[w]}</button>`;
                    })
                    .join('')}
                </div>
              </div>`
        }
        <div class="field">
          <label class="field__label" for="dk-start">${S.recurring.startLabel}</label>
          <input id="dk-start" class="field__input" type="date" value="${f.start}" />
        </div>
        <div class="field">
          <label class="field__label" for="dk-end">${S.recurring.endLabel}</label>
          <input id="dk-end" class="field__input" type="date" value="${f.end}" />
        </div>
        <div class="field">
          <label class="field__label" for="dk-note">${S.input.noteLabel}</label>
          <input id="dk-note" class="field__input" type="text" placeholder="${S.input.notePlaceholder}" value="${escapeHtml(f.note)}" />
        </div>
      </section>
      ${f.freq === 'monthly' ? `<p class="dm-hint">${S.recurring.dayClampHint}</p>` : ''}

      <div class="submit-bar">
        ${state.editing ? `<button type="button" class="btn btn--danger submit-bar__delete" data-dk="delete">${S.recurring.deleteBtn}</button>` : ''}
        <button type="button" class="btn btn--primary submit-bar__save" data-dk="save">${S.recurring.save}</button>
      </div>

      ${
        state.generatedTxs.length > 0
          ? `<section class="recent">
              <h3 class="recent__title">${S.recurring.generatedTitle}</h3>
              <div class="cal-day__card">
                ${state.generatedTxs
                  .map((tx) => {
                    const isOut = tx.kind === 'out';
                    return `
                      <button type="button" class="tx-row" data-edit-tx="${tx.id}">
                        <span class="tx-row__icon" style="color:var(--accent)">${renderIconSvg('calendar', 18)}</span>
                        <span class="tx-row__main">
                          <span class="tx-row__cat">${formatShortDateWithWeekday(tx.date)}</span>
                          ${tx.note ? `<span class="tx-row__meta">${escapeHtml(tx.note)}</span>` : ''}
                        </span>
                        <span class="tx-row__amount ${isOut ? 'tx-row__amount--out' : 'tx-row__amount--in'}">${formatMoney(isOut ? -tx.amount : tx.amount, { showSign: true, sep: s })}</span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </section>`
          : ''
      }
    `;

    wrap.querySelector('[data-dk="cancel"]').addEventListener('click', () => {
      state.mode = 'list';
      state.dirty = false;
      syncDirty();
      render();
    });

    wrap.querySelectorAll('[data-dk-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        f.kind = btn.dataset.dkKind;
        f.catId = state.categoriesByKind[f.kind]?.[0]?.id || '';
        state.dirty = true;
        render();
      });
    });

    wrap.querySelector('#dk-name').addEventListener('input', (e) => { f.name = e.target.value; state.dirty = true; syncDirty(); });
    wrap.querySelector('#dk-amount').addEventListener('input', (e) => {
      f.amount = Math.max(0, parseMoney(e.target.value));
      e.target.value = f.amount > 0 ? formatNumber(f.amount, s) : '';
      state.dirty = true;
      syncDirty();
    });
    wrap.querySelector('#dk-cat').addEventListener('change', (e) => { f.catId = e.target.value; state.dirty = true; syncDirty(); });
    wrap.querySelector('#dk-freq').addEventListener('change', (e) => { f.freq = e.target.value; state.dirty = true; render(); });
    const dayInput = wrap.querySelector('#dk-day');
    if (dayInput) dayInput.addEventListener('input', (e) => { f.day = Number(e.target.value) || 1; state.dirty = true; syncDirty(); });
    wrap.querySelectorAll('[data-dk-wd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = Number(btn.dataset.dkWd);
        if (f.weekdays.includes(w)) {
          if (f.weekdays.length > 1) f.weekdays = f.weekdays.filter((x) => x !== w);
        } else {
          f.weekdays.push(w);
        }
        state.dirty = true;
        render();
      });
    });
    wrap.querySelector('#dk-start').addEventListener('change', (e) => { f.start = e.target.value; state.dirty = true; syncDirty(); });
    wrap.querySelector('#dk-end').addEventListener('change', (e) => { f.end = e.target.value; state.dirty = true; syncDirty(); });
    wrap.querySelector('#dk-note').addEventListener('input', (e) => { f.note = e.target.value; state.dirty = true; syncDirty(); });

    wrap.querySelector('[data-dk="save"]').addEventListener('click', async () => {
      if (f.amount <= 0) {
        showToast(S.input.invalidAmount);
        return;
      }
      if (!isValidDateKey(f.start)) {
        showToast(S.datePicker.invalidDate);
        return;
      }
      const rule = f.freq === 'weekly'
        ? { freq: 'weekly', weekdays: f.weekdays, interval: 1 }
        : { freq: 'monthly', day: Math.max(1, Math.min(31, Math.trunc(f.day || 1))), interval: 1 };

      await saveRecurring({
        id: state.editing?.id,
        bookId: state.bookId,
        name: f.name,
        kind: f.kind,
        amount: f.amount,
        catId: f.catId,
        note: f.note,
        rule,
        start: f.start,
        end: f.end || null,
        lastGenerated: state.editing?.lastGenerated || null,
        createdAt: state.editing?.createdAt,
      });

      const generated = await processRecurringTransactions(state.todayKey, state.bookId);
      state.mode = 'list';
      state.dirty = false;
      syncDirty();
      showToast(generated > 0 ? S.recurring.generatedHint(generated) : S.recurring.saved);
      await loadList();
    });

    const delBtn = wrap.querySelector('[data-dk="delete"]');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: S.recurring.confirmDeleteTitle,
          message: S.recurring.confirmDeleteBody(state.editing.name || S.recurring.title),
          confirmText: S.common.delete,
          cancelText: S.common.cancel,
          danger: true,
        });
        if (!ok || destroyed) return;
        await deleteRecurring(state.editing.id);
        state.mode = 'list';
        state.editing = null;
        state.dirty = false;
        syncDirty();
        showToast(S.recurring.deleted);
        await loadList();
      });
    }

    wrap.querySelectorAll('[data-edit-tx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate('nhap', { edit: btn.dataset.editTx, returnHash: '#dinhki' });
      });
    });
  }

  function render() {
    if (destroyed) return;
    syncDirty();
    if (state.mode === 'form') renderForm();
    else renderList();
  }

  async function init() {
    const [bookId, settings] = await Promise.all([getActiveBookId(), getAllSettings()]);
    if (destroyed) return;
    state.bookId = bookId;
    state.settings = settings;
    state.todayKey = getDefaultDate(new Date(), settings.dayCutoff);
    const [outCats, inCats] = await Promise.all([
      getCategories(bookId, 'out'),
      getCategories(bookId, 'in'),
    ]);
    if (destroyed) return;
    state.categoriesByKind = { out: outCats, in: inCats };
    state.categoriesById = new Map([...outCats, ...inCats].map((c) => [c.id, c]));
    await loadList();
  }

  init();

  return () => {
    destroyed = true;
    if (topbarActions && addBtn && topbarActions.contains(addBtn)) {
      addBtn.remove();
    }
  };
}
