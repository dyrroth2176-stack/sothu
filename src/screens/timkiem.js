// Màn hình Tìm kiếm (Mốc 5: mục 4.7 đặc tả).
import { S } from '../lib/strings.js';
import { getActiveBookId, getAllSettings, getCategories, listAllTransactionsByBook } from '../lib/db.js';
import { formatShortDateWithWeekday } from '../lib/dates.js';
import { formatMoney, parseMoney } from '../lib/money.js';
import { summarizeTransactions } from '../lib/reports.js';
import { buildTransactionsCsv, triggerFileDownload } from '../lib/backup.js';
import { renderIconSvg } from '../ui/icons.js';
import { navigate } from '../router.js';
import { showToast } from '../ui/toast.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderTimkiem(root, params) {
  let destroyed = false;

  const state = {
    bookId: null,
    settings: null,
    categoriesById: new Map(),
    allTxs: [],
    query: params?.get('q') || '',
    yearFilter: params?.get('year') || 'all',
  };

  root.innerHTML = `<div class="timkiem" id="timkiem-screen"></div>`;
  const wrap = root.querySelector('#timkiem-screen');
  const titleEl = document.getElementById('title');

  function sep() {
    return state.settings?.currencySeparator || '.';
  }

  function currentHash() {
    const p = new URLSearchParams();
    if (state.query) p.set('q', state.query);
    if (state.yearFilter !== 'all') p.set('year', state.yearFilter);
    const qs = p.toString();
    return qs ? `#timkiem?${qs}` : '#timkiem';
  }

  function availableYears() {
    const set = new Set();
    for (const tx of state.allTxs) {
      if (tx.date && tx.date.length >= 4) set.add(tx.date.slice(0, 4));
    }
    return [...set].sort((a, b) => (a < b ? 1 : -1));
  }

  function getFiltered() {
    const q = state.query.trim().toLowerCase();
    const numericQ = q ? parseMoney(q) : 0;

    return state.allTxs.filter((tx) => {
      if (state.yearFilter !== 'all' && !tx.date.startsWith(state.yearFilter)) {
        return false;
      }
      if (!q) return true;
      const cat = state.categoriesById.get(tx.catId);
      const catName = (cat?.name || '').toLowerCase();
      const note = (tx.note || '').toLowerCase();
      const amtStr = String(tx.amount);
      return (
        note.includes(q) ||
        catName.includes(q) ||
        amtStr.includes(q.replace(/\D+/g, '') || '__none__') ||
        (numericQ > 0 && tx.amount === numericQ)
      );
    });
  }

  function render() {
    if (destroyed || !state.settings) return;
    if (titleEl) {
      titleEl.textContent =
        state.yearFilter === 'all' ? S.search.titleAll : S.search.titleYear(state.yearFilter);
    }

    const filtered = getFiltered();
    const summary = summarizeTransactions(filtered);
    const s = sep();
    const years = availableYears();

    // Nhóm theo ngày giảm dần
    const groups = [];
    const byDate = new Map();
    for (const tx of filtered) {
      let g = byDate.get(tx.date);
      if (!g) {
        g = { date: tx.date, items: [] };
        byDate.set(tx.date, g);
        groups.push(g);
      }
      g.items.push(tx);
    }

    wrap.innerHTML = `
      <div class="search-bar">
        <span class="search-bar__icon">${renderIconSvg('search', 18)}</span>
        <input
          id="search-input"
          class="search-bar__input"
          type="search"
          placeholder="${S.search.placeholder}"
          value="${escapeHtml(state.query)}"
          autocomplete="off"
        />
        <select id="search-year" class="search-bar__select" aria-label="${S.search.allTime}">
          <option value="all" ${state.yearFilter === 'all' ? 'selected' : ''}>${S.search.allTime}</option>
          ${years.map((y) => `<option value="${y}" ${state.yearFilter === y ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
        <button type="button" class="search-bar__csv" data-action="export-csv" aria-label="${S.search.exportCsv}">CSV</button>
      </div>

      <section class="cal-summary">
        <div class="cal-summary__item">
          <span class="cal-summary__label">${S.calendar.income}</span>
          <span class="cal-summary__val cal-summary__val--in">${formatMoney(summary.income, { sep: s })}</span>
        </div>
        <div class="cal-summary__item">
          <span class="cal-summary__label">${S.calendar.expense}</span>
          <span class="cal-summary__val cal-summary__val--out">${formatMoney(summary.expense, { sep: s })}</span>
        </div>
        <div class="cal-summary__item">
          <span class="cal-summary__label">${S.calendar.total}</span>
          <span class="cal-summary__val ${summary.net > 0 ? 'cal-summary__val--in' : summary.net < 0 ? 'cal-summary__val--out' : ''}">${formatMoney(summary.net, { showSign: true, sep: s })}</span>
        </div>
      </section>

      <div class="search-results" id="search-results">
        ${
          groups.length === 0
            ? `<p class="cal-day__empty">${S.search.noResult}</p>`
            : groups
                .map(
                  (g) => `
                  <section class="search-group">
                    <h3 class="search-group__date">${formatShortDateWithWeekday(g.date)}</h3>
                    <div class="cal-day__card">
                      ${g.items
                        .map((tx) => {
                          const cat = state.categoriesById.get(tx.catId);
                          const isOut = tx.kind === 'out';
                          return `
                            <button type="button" class="tx-row" data-edit-tx="${tx.id}">
                              <span class="tx-row__icon" style="color:${cat?.color || 'var(--text-dim)'}">${renderIconSvg(cat?.icon || 'tag', 20)}</span>
                              <span class="tx-row__main">
                                <span class="tx-row__cat">${escapeHtml(cat?.name || S.input.unknownCategory)}</span>
                                ${tx.note ? `<span class="tx-row__meta">${escapeHtml(tx.note)}</span>` : ''}
                              </span>
                              <span class="tx-row__amount ${isOut ? 'tx-row__amount--out' : 'tx-row__amount--in'}">${formatMoney(isOut ? -tx.amount : tx.amount, { showSign: true, sep: s })}</span>
                            </button>
                          `;
                        })
                        .join('')}
                    </div>
                  </section>
                `,
                )
                .join('')
        }
      </div>
    `;

    const inputEl = wrap.querySelector('#search-input');
    inputEl.addEventListener('input', (e) => {
      state.query = e.target.value;
      const pos = inputEl.selectionStart;
      render();
      const nextInput = wrap.querySelector('#search-input');
      nextInput?.focus();
      nextInput?.setSelectionRange(pos, pos);
    });

    wrap.querySelector('#search-year').addEventListener('change', (e) => {
      state.yearFilter = e.target.value;
      render();
    });

    wrap.querySelector('[data-action="export-csv"]').addEventListener('click', () => {
      const list = getFiltered();
      if (list.length === 0) {
        showToast(S.settings.csvEmpty);
        return;
      }
      const csv = buildTransactionsCsv(list, state.categoriesById);
      const suffix = state.yearFilter === 'all' ? 'toan-thoi-gian' : state.yearFilter;
      triggerFileDownload(`sothu-timkiem-${suffix}.csv`, csv, 'text/csv;charset=utf-8');
      showToast(S.search.exported);
    });

    wrap.querySelectorAll('[data-edit-tx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate('nhap', { edit: btn.dataset.editTx, returnHash: currentHash() });
      });
    });
  }

  async function init() {
    const [bookId, settings] = await Promise.all([getActiveBookId(), getAllSettings()]);
    if (destroyed) return;
    state.bookId = bookId;
    state.settings = settings;
    const [cats, txs] = await Promise.all([
      getCategories(bookId),
      listAllTransactionsByBook(bookId),
    ]);
    if (destroyed) return;
    state.categoriesById = new Map(cats.map((c) => [c.id, c]));
    state.allTxs = txs;
    render();
  }

  init();

  return () => {
    destroyed = true;
  };
}
