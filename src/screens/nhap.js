// Màn hình Nhập vào (Mốc 1: mục 4.1 đặc tả).
import { S } from '../lib/strings.js';
import {
  addTransaction,
  deleteTransaction,
  getActiveBookId,
  getAllSettings,
  getCategories,
  getNoteSuggestions,
  getTransaction,
  listRecentTransactions,
  setSetting,
  updateTransaction,
} from '../lib/db.js';
import {
  addDays,
  formatDateDMY,
  formatDateWithWeekday,
  formatShortDateWithWeekday,
  getDefaultDate,
} from '../lib/dates.js';
import { CURRENCY_SYMBOL, formatMoney, formatNumber, parseMoney } from '../lib/money.js';
import { evaluateExpression, hasOperator } from '../lib/calc.js';
import { renderIconSvg } from '../ui/icons.js';
import { openDatePicker } from '../ui/datepicker.js';
import { createCalculatorPad } from '../ui/calc.js';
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

export function renderNhap(root, params) {
  let destroyed = false;

  const state = {
    bookId: null,
    settings: null,
    kind: 'out',
    date: '',
    note: '',
    amount: 0,
    expr: '',
    selectedCatId: null,
    editingId: null,
    categoriesByKind: { out: [], in: [] },
    categoriesById: new Map(),
    noteSuggestions: [],
    recent: [],
  };

  root.innerHTML = `<div class="nhap" id="nhap-form"></div>`;
  const formRoot = root.querySelector('#nhap-form');

  let calcPad = null;
  let onKeyDown = null;

  function sep() {
    return state.settings?.currencySeparator || '.';
  }

  function updateDirtyFlag() {
    const dirty =
      state.editingId !== null ||
      state.amount > 0 ||
      state.expr.length > 0 ||
      state.note.trim().length > 0;
    if (dirty) {
      formRoot.setAttribute('data-dirty', 'true');
    } else {
      formRoot.removeAttribute('data-dirty');
    }
  }

  function currentAmount() {
    if (state.settings?.useCalculatorKeyboard && state.expr) {
      const res = evaluateExpression(state.expr);
      return res.ok && res.value > 0 ? res.value : 0;
    }
    return state.amount;
  }

  function canSubmit() {
    return currentAmount() > 0 && Boolean(state.selectedCatId);
  }

  function syncSubmitButton() {
    const submitBtn = formRoot.querySelector('[data-action="submit"]');
    if (!submitBtn) return;
    submitBtn.disabled = !canSubmit();
  }

  function syncAmountDisplay() {
    const input = formRoot.querySelector('#nhap-amount');
    if (!input) return;
    if (state.settings?.useCalculatorKeyboard && state.expr) {
      input.value = hasOperator(state.expr)
        ? state.exprDisplay || formatNumber(state.amount, sep())
        : state.amount > 0
          ? formatNumber(state.amount, sep())
          : '';
    } else {
      input.value = state.amount > 0 ? formatNumber(state.amount, sep()) : '';
    }
  }

  async function refreshData() {
    const [outCats, inCats, recent, suggestions] = await Promise.all([
      getCategories(state.bookId, 'out'),
      getCategories(state.bookId, 'in'),
      listRecentTransactions(state.bookId, 20),
      getNoteSuggestions(state.bookId, state.kind, 12),
    ]);
    state.categoriesByKind = { out: outCats, in: inCats };
    state.categoriesById = new Map([...outCats, ...inCats].map((c) => [c.id, c]));
    state.recent = recent;
    state.noteSuggestions = suggestions;
  }

  async function refreshSuggestions() {
    state.noteSuggestions = await getNoteSuggestions(state.bookId, state.kind, 12);
    renderNoteSuggestions();
  }

  function renderNoteSuggestions(filter = '') {
    const listEl = formRoot.querySelector('#nhap-note-suggestions');
    const noteEl = formRoot.querySelector('#nhap-note');
    if (!listEl || !noteEl) return;
    if (document.activeElement !== noteEl) {
      listEl.innerHTML = '';
      listEl.hidden = true;
      return;
    }
    const q = filter.trim().toLowerCase();
    const matched = state.noteSuggestions.filter(
      (n) => (!q || n.toLowerCase().includes(q)) && n.toLowerCase() !== q,
    );
    if (matched.length === 0) {
      listEl.innerHTML = '';
      listEl.hidden = true;
      return;
    }
    listEl.innerHTML = matched
      .slice(0, 6)
      .map(
        (note) =>
          `<button type="button" class="suggest__item" data-note="${escapeHtml(note)}">${escapeHtml(note)}</button>`,
      )
      .join('');
    listEl.hidden = false;
  }

  function render() {
    if (destroyed || !state.settings) return;
    const isOut = state.kind === 'out';
    const isEditing = state.editingId !== null;
    const cats = state.categoriesByKind[state.kind] || [];
    const amountLabel = isOut ? S.input.amountExpense : S.input.amountIncome;
    const submitLabel = isEditing
      ? S.input.saveChanges
      : isOut
        ? S.input.submitExpense
        : S.input.submitIncome;
    const useCalc = Boolean(state.settings.useCalculatorKeyboard);
    const continuous = Boolean(state.settings.continuousEntry);

    formRoot.classList.toggle('nhap--income', !isOut);
    formRoot.classList.toggle('nhap--calc-open', Boolean(calcPad?.isOpen()));

    formRoot.innerHTML = `
      ${
        isEditing
          ? `<div class="edit-banner" role="status">
              <span>${S.input.editingBanner}</span>
              <button type="button" class="edit-banner__cancel" data-action="cancel-edit">${S.input.cancelEdit}</button>
            </div>`
          : ''
      }

      <div class="seg" role="tablist" aria-label="${S.tabs.nhap}">
        <button type="button" role="tab" class="seg__btn ${isOut ? 'seg__btn--active seg__btn--out' : ''}" aria-selected="${isOut}" data-kind="out">${S.input.expense}</button>
        <button type="button" role="tab" class="seg__btn ${!isOut ? 'seg__btn--active seg__btn--in' : ''}" aria-selected="${!isOut}" data-kind="in">${S.input.income}</button>
      </div>

      <section class="form-card">
        <div class="field field--date">
          <span class="field__label">${S.input.dateLabel}</span>
          <div class="date-ctrl">
            <button type="button" class="date-ctrl__step" data-action="prev-day" aria-label="${S.input.prevDay}">‹</button>
            <button type="button" class="date-ctrl__value" data-action="pick-date" aria-label="${S.input.pickDate}">${formatDateWithWeekday(state.date)}</button>
            <button type="button" class="date-ctrl__step" data-action="next-day" aria-label="${S.input.nextDay}">›</button>
          </div>
        </div>

        <div class="field field--note">
          <label class="field__label" for="nhap-note">${S.input.noteLabel}</label>
          <div class="note-wrap">
            <input
              id="nhap-note"
              class="field__input"
              type="text"
              placeholder="${S.input.notePlaceholder}"
              value="${escapeHtml(state.note)}"
              autocomplete="off"
            />
            <div id="nhap-note-suggestions" class="suggest" hidden></div>
          </div>
        </div>

        <div class="field field--amount">
          <label class="field__label" for="nhap-amount">${amountLabel}</label>
          <div class="amount-wrap">
            <input
              id="nhap-amount"
              class="amount-input ${isOut ? 'amount-input--out' : 'amount-input--in'}"
              type="text"
              inputmode="${useCalc ? 'none' : 'numeric'}"
              ${useCalc ? 'readonly' : ''}
              placeholder="${S.input.amountPlaceholder}"
              value=""
              autocomplete="off"
              aria-label="${amountLabel}"
            />
            <span class="amount-unit">${CURRENCY_SYMBOL}</span>
            <button
              type="button"
              class="calc-toggle ${useCalc ? 'calc-toggle--on' : ''}"
              data-action="toggle-calc"
              aria-pressed="${useCalc}"
              aria-label="${S.input.calcKeyboardToggle}"
              title="${S.input.calcKeyboard}"
            >${renderIconSvg('calc', 20)}</button>
          </div>
        </div>
      </section>

      <section class="cat-section" aria-label="${S.input.categoryLabel}">
        <div class="cat-section__head">
          <span class="cat-section__title">${S.input.categoryLabel}</span>
          <label class="toggle-inline">
            <input type="checkbox" id="nhap-continuous" ${continuous ? 'checked' : ''} />
            <span>${S.input.continuousMode}</span>
          </label>
        </div>

        <div class="cat-grid">
          ${cats
            .map((cat) => {
              const selected = cat.id === state.selectedCatId;
              return `
                <button
                  type="button"
                  class="cat-item ${selected ? 'cat-item--selected' : ''}"
                  data-cat-id="${cat.id}"
                  aria-pressed="${selected}"
                  title="${escapeHtml(cat.name)}"
                >
                  <span class="cat-item__icon" style="color:${cat.color}">${renderIconSvg(cat.icon, 24)}</span>
                  <span class="cat-item__name">${escapeHtml(cat.name)}</span>
                </button>
              `;
            })
            .join('')}
          <button type="button" class="cat-item cat-item--edit" data-action="edit-categories">
            <span class="cat-item__icon">${renderIconSvg('edit', 22)}</span>
            <span class="cat-item__name">${S.input.editCategories}</span>
          </button>
        </div>
      </section>

      <div class="submit-bar">
        ${
          isEditing
            ? `<button type="button" class="btn btn--danger submit-bar__delete" data-action="delete">${S.input.deleteTx}</button>`
            : ''
        }
        <button type="button" class="btn btn--primary submit-bar__save" data-action="submit" ${canSubmit() ? '' : 'disabled'}>
          ${submitLabel}
        </button>
      </div>

      <section class="recent">
        <h2 class="recent__title">${S.input.recentTitle}</h2>
        ${
          state.recent.length === 0
            ? `<p class="recent__empty">${S.input.recentEmpty}</p>`
            : `<div class="recent__list">
                ${state.recent
                  .map((tx) => {
                    const cat = state.categoriesById.get(tx.catId);
                    const catName = cat ? cat.name : S.input.unknownCategory;
                    const catColor = cat ? cat.color : 'var(--text-dim)';
                    const catIcon = cat ? cat.icon : 'tag';
                    const isTxOut = tx.kind === 'out';
                    const amountText = formatMoney(isTxOut ? -tx.amount : tx.amount, {
                      showSign: true,
                      sep: sep(),
                    });
                    const active = tx.id === state.editingId;
                    return `
                      <button type="button" class="tx-row ${active ? 'tx-row--active' : ''}" data-edit-tx="${tx.id}">
                        <span class="tx-row__icon" style="color:${catColor}">${renderIconSvg(catIcon, 20)}</span>
                        <span class="tx-row__main">
                          <span class="tx-row__cat">${escapeHtml(catName)}</span>
                          <span class="tx-row__meta">${formatShortDateWithWeekday(tx.date)}${tx.note ? ` · ${escapeHtml(tx.note)}` : ''}</span>
                        </span>
                        <span class="tx-row__amount ${isTxOut ? 'tx-row__amount--out' : 'tx-row__amount--in'}">${amountText}</span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </section>
    `;

    syncAmountDisplay();
    updateDirtyFlag();
    bindFormEvents();
  }

  function bindFormEvents() {
    // Đổi tab Chi tiêu | Thu nhập
    formRoot.querySelectorAll('[data-kind]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextKind = btn.dataset.kind;
        if (nextKind === state.kind) return;
        state.kind = nextKind;
        const nextCats = state.categoriesByKind[nextKind] || [];
        if (!nextCats.some((c) => c.id === state.selectedCatId)) {
          state.selectedCatId = null;
        }
        render();
        await refreshSuggestions();
      });
    });

    // Nút ngày < > và hộp chọn ngày
    formRoot.querySelector('[data-action="prev-day"]').addEventListener('click', () => {
      state.date = addDays(state.date, -1);
      render();
    });
    formRoot.querySelector('[data-action="next-day"]').addEventListener('click', () => {
      state.date = addDays(state.date, 1);
      render();
    });
    formRoot.querySelector('[data-action="pick-date"]').addEventListener('click', async () => {
      calcPad?.hide();
      const picked = await openDatePicker({
        value: state.date,
        firstDayOfWeek: state.settings.firstDayOfWeek,
        dayCutoff: state.settings.dayCutoff,
      });
      if (picked && !destroyed) {
        state.date = picked;
        render();
      }
    });

    // Ghi chú + gợi ý từ lịch sử
    const noteInput = formRoot.querySelector('#nhap-note');
    const suggestBox = formRoot.querySelector('#nhap-note-suggestions');
    noteInput.addEventListener('focus', () => {
      calcPad?.hide();
      renderNoteSuggestions(noteInput.value);
    });
    noteInput.addEventListener('input', (e) => {
      state.note = e.target.value;
      updateDirtyFlag();
      renderNoteSuggestions(state.note);
    });
    noteInput.addEventListener('blur', () => {
      setTimeout(() => {
        if (suggestBox) suggestBox.hidden = true;
      }, 150);
    });
    suggestBox.addEventListener('mousedown', (e) => {
      const btn = e.target.closest('[data-note]');
      if (!btn) return;
      e.preventDefault();
      state.note = btn.dataset.note;
      noteInput.value = state.note;
      suggestBox.hidden = true;
      updateDirtyFlag();
    });

    // Ô số tiền
    const amountInput = formRoot.querySelector('#nhap-amount');
    if (state.settings.useCalculatorKeyboard) {
      amountInput.addEventListener('click', () => {
        calcPad.setValue(state.expr || state.amount);
        calcPad.show();
        formRoot.classList.add('nhap--calc-open');
      });
    } else {
      amountInput.addEventListener('input', (e) => {
        const parsed = parseMoney(e.target.value);
        state.amount = Math.max(0, parsed);
        state.expr = state.amount > 0 ? String(state.amount) : '';
        state.exprDisplay = '';
        e.target.value = state.amount > 0 ? formatNumber(state.amount, sep()) : '';
        updateDirtyFlag();
        syncSubmitButton();
      });
    }

    // Nút bật/tắt bàn phím máy tính
    formRoot.querySelector('[data-action="toggle-calc"]').addEventListener('click', async () => {
      const next = !state.settings.useCalculatorKeyboard;
      state.settings.useCalculatorKeyboard = next;
      await setSetting('useCalculatorKeyboard', next);
      if (!next) {
        calcPad?.hide();
      } else {
        calcPad.setValue(state.amount);
      }
      render();
      if (next) {
        calcPad.show();
        formRoot.classList.add('nhap--calc-open');
      } else {
        formRoot.querySelector('#nhap-amount')?.focus();
      }
    });

    // Công tắc chế độ nhập liên tục
    formRoot.querySelector('#nhap-continuous').addEventListener('change', async (e) => {
      state.settings.continuousEntry = e.target.checked;
      await setSetting('continuousEntry', e.target.checked);
    });

    // Chọn danh mục
    formRoot.querySelectorAll('[data-cat-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCatId = btn.dataset.catId;
        formRoot.querySelectorAll('[data-cat-id]').forEach((el) => {
          const on = el.dataset.catId === state.selectedCatId;
          el.classList.toggle('cat-item--selected', on);
          el.setAttribute('aria-pressed', String(on));
        });
        syncSubmitButton();
      });
    });

    // Nút Chỉnh sửa danh mục -> mở màn Quản lý danh mục (#danhmuc)
    formRoot.querySelector('[data-action="edit-categories"]').addEventListener('click', () => {
      calcPad?.hide();
      navigate('danhmuc', { kind: state.kind, returnHash: '#nhap' });
    });

    // Hủy sửa
    const cancelEditBtn = formRoot.querySelector('[data-action="cancel-edit"]');
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        exitEditMode();
        if (!returnAfterEdit()) render();
      });
    }

    // Lưu khoản
    formRoot.querySelector('[data-action="submit"]').addEventListener('click', handleSave);

    // Xóa khoản (chỉ hiện ở chế độ sửa, luôn hỏi xác nhận)
    const deleteBtn = formRoot.querySelector('[data-action="delete"]');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', handleDelete);
    }

    // Chạm khoản gần đây để sửa
    formRoot.querySelectorAll('[data-edit-tx]').forEach((btn) => {
      btn.addEventListener('click', () => loadTxForEdit(btn.dataset.editTx));
    });
  }

  const returnHash = params?.get('returnHash') || '';
  const returnTarget = params?.get('returnTo') === 'lich'
    ? {
        route: 'lich',
        ym: params.get('ym') || '',
        date: params.get('date') || '',
      }
    : null;

  function returnAfterEdit() {
    if (returnHash && returnHash.startsWith('#')) {
      location.hash = returnHash;
      return true;
    }
    if (!returnTarget) return false;
    const nextParams = {};
    if (returnTarget.ym) nextParams.ym = returnTarget.ym;
    if (returnTarget.date) nextParams.date = returnTarget.date;
    navigate(returnTarget.route, nextParams);
    return true;
  }

  function clearFormFields({ resetDate = false, resetCat = false } = {}) {
    state.amount = 0;
    state.expr = '';
    state.exprDisplay = '';
    state.note = '';
    if (resetDate) {
      state.date = getDefaultDate(new Date(), state.settings.dayCutoff);
    }
    if (resetCat) {
      state.selectedCatId = null;
    }
    calcPad?.setValue(0);
    calcPad?.hide();
  }

  function exitEditMode() {
    state.editingId = null;
    clearFormFields({ resetDate: true, resetCat: true });
    if (!returnTarget && location.hash.includes('?')) {
      history.replaceState(null, '', '#nhap');
    }
  }

  async function loadTxForEdit(txId) {
    const tx = await getTransaction(txId);
    if (!tx || destroyed) return;
    state.editingId = tx.id;
    state.kind = tx.kind;
    state.date = tx.date;
    state.note = tx.note || '';
    state.amount = tx.amount;
    state.expr = String(tx.amount);
    state.exprDisplay = '';
    state.selectedCatId = tx.catId;
    calcPad?.setValue(tx.amount);
    calcPad?.hide();
    render();
    await refreshSuggestions();
    root.scrollTop = 0;
  }

  async function handleSave() {
    // Nếu người dùng đang có phép tính chưa bấm "=", tự tính trước khi lưu.
    let finalAmount = state.amount;
    if (state.settings.useCalculatorKeyboard && state.expr) {
      const res = evaluateExpression(state.expr);
      if (!res.ok) {
        showToast(res.error === 'div0' ? S.input.divByZero : S.input.invalidAmount);
        return;
      }
      finalAmount = res.value;
    }

    if (!Number.isInteger(finalAmount) || finalAmount <= 0) {
      showToast(S.input.invalidAmount);
      return;
    }
    if (!state.selectedCatId) {
      showToast(S.input.selectCategory);
      return;
    }

    const wasEditing = state.editingId !== null;
    if (wasEditing) {
      await updateTransaction(state.editingId, {
        kind: state.kind,
        date: state.date,
        amount: finalAmount,
        catId: state.selectedCatId,
        note: state.note,
      });
      exitEditMode();
      showToast(S.input.updated);
      if (returnAfterEdit()) return;
      await refreshData();
      render();
      return;
    }

    await addTransaction({
      bookId: state.bookId,
      kind: state.kind,
      date: state.date,
      amount: finalAmount,
      catId: state.selectedCatId,
      note: state.note,
    });

    if (state.settings.continuousEntry) {
      // Giữ nguyên màn, giữ ngày + loại + danh mục, xóa nhanh tiền và ghi chú để nhập tiếp.
      clearFormFields({ resetDate: false, resetCat: false });
    } else {
      // Tắt nhập liên tục: xóa trắng toàn bộ form về mặc định.
      clearFormFields({ resetDate: true, resetCat: true });
    }

    await refreshData();
    render();
    showToast(S.input.saved);
  }

  async function handleDelete() {
    if (!state.editingId) return;
    calcPad?.hide();
    const cat = state.categoriesById.get(state.selectedCatId);
    const catName = cat ? cat.name : S.input.unknownCategory;
    const amountText = formatMoney(currentAmount() || state.amount, { sep: sep() });
    const dateText = formatDateDMY(state.date);

    const ok = await confirmDialog({
      title: S.input.confirmDeleteTitle,
      message: S.input.confirmDeleteBody(catName, amountText, dateText),
      confirmText: S.common.delete,
      cancelText: S.common.cancel,
      danger: true,
    });
    if (!ok || destroyed) return;

    await deleteTransaction(state.editingId);
    exitEditMode();
    showToast(S.input.deleted);
    if (returnAfterEdit()) return;
    await refreshData();
    render();
  }

  async function init() {
    const [bookId, settings] = await Promise.all([getActiveBookId(), getAllSettings()]);
    if (destroyed) return;

    state.bookId = bookId;
    state.settings = settings;
    state.kind = settings.defaultInputKind === 'in' ? 'in' : 'out';
    state.date = getDefaultDate(new Date(), settings.dayCutoff);

    calcPad = createCalculatorPad({
      sep: sep(),
      onChange({ expr, formatted, amount }) {
        state.expr = expr;
        state.exprDisplay = formatted;
        state.amount = amount;
        syncAmountDisplay();
        updateDirtyFlag();
        syncSubmitButton();
      },
      onError(msg) {
        showToast(msg);
      },
      onClose() {
        formRoot.classList.remove('nhap--calc-open');
      },
    });
    root.appendChild(calcPad.el);

    // Hỗ trợ gõ bàn phím vật lý khi bàn phím máy tính đang mở (tiện cho desktop & kiểm thử).
    onKeyDown = (e) => {
      if (!calcPad?.isOpen()) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') && !e.target.readOnly) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        calcPad.pressKey(e.key);
      } else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        e.preventDefault();
        calcPad.pressKey(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        calcPad.pressKey('Del');
      } else if (e.key === 'Delete') {
        e.preventDefault();
        calcPad.pressKey('AC');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        calcPad.pressKey('OK');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        calcPad.hide();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    await refreshData();
    if (destroyed) return;

    const editId = params?.get('edit');
    if (editId) {
      await loadTxForEdit(editId);
    } else {
      render();
    }
  }

  init();

  // Hàm dọn dẹp khi chuyển sang tab khác
  return () => {
    destroyed = true;
    if (onKeyDown) window.removeEventListener('keydown', onKeyDown);
    calcPad?.el.remove();
  };
}
