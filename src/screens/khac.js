// Màn hình Khác — Cài đặt cơ bản, Sổ kế toán, Chủ đề, Báo cáo, Sao lưu/CSV, Giới thiệu (Mốc 5: mục 4.6).
import { S } from '../lib/strings.js';
import {
  clearAllData,
  createBook,
  deleteBook,
  getActiveBookId,
  getAllSettings,
  getCategories,
  getInitialBalance,
  getTransactionsByDateRange,
  listBooks,
  renameBook,
  setActiveBookId,
  setInitialBalance,
  setSetting,
} from '../lib/db.js';
import { APP_VERSION, checkForUpdate } from '../lib/update.js';
import { THEMES, applyTheme } from '../lib/theme.js';
import { formatMoney, formatNumber, parseMoney } from '../lib/money.js';
import { getDefaultDate, getMonthPeriod, getPeriodForDate } from '../lib/dates.js';
import {
  buildTransactionsCsv,
  exportBackupData,
  makeBackupFilename,
  parseBackupJson,
  restoreBackupData,
  triggerFileDownload,
} from '../lib/backup.js';
import { hashPin, isValidPinFormat } from '../lib/pin.js';
import { confirmDialog, openModal } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function promptTextModal({ title, placeholder = '', value = '', inputMode = 'text', confirmText = S.common.ok }) {
  return new Promise((resolve) => {
    const html = `
      <h2 class="modal__title">${escapeHtml(title)}</h2>
      <input id="modal-text-input" class="dp__manual-input" type="text" inputmode="${inputMode}" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(value)}" autocomplete="off" />
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-action="cancel">${S.common.cancel}</button>
        <button type="button" class="btn btn--primary" data-action="ok">${escapeHtml(confirmText)}</button>
      </div>
    `;
    const { dialog, close } = openModal({
      ariaLabel: title,
      content: html,
      onClose: (v) => resolve(v),
    });
    const input = dialog.querySelector('#modal-text-input');
    input.focus();
    input.select();
    const submit = () => close(input.value);
    dialog.querySelector('[data-action="cancel"]').addEventListener('click', () => close(null));
    dialog.querySelector('[data-action="ok"]').addEventListener('click', submit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
  });
}

export function renderKhac(root) {
  let destroyed = false;

  const state = {
    bookId: null,
    books: [],
    settings: null,
    initialBalance: 0,
    csvFrom: '',
    csvTo: '',
  };

  root.innerHTML = `<div class="khac-stack" id="khac-screen"></div>`;
  const wrap = root.querySelector('#khac-screen');

  async function loadAll() {
    const [bookId, books, settings] = await Promise.all([
      getActiveBookId(),
      listBooks(),
      getAllSettings(),
    ]);
    if (destroyed) return;
    state.bookId = bookId;
    state.books = books;
    state.settings = settings;
    state.initialBalance = await getInitialBalance(bookId);

    const todayKey = getDefaultDate(new Date(), settings.dayCutoff);
    const cur = getPeriodForDate(todayKey, settings.monthStartDay || 1);
    const period = getMonthPeriod(cur.year, cur.month, settings.monthStartDay || 1);
    if (!state.csvFrom) state.csvFrom = period.start;
    if (!state.csvTo) state.csvTo = period.end;

    render();
  }

  function sep() {
    return state.settings?.currencySeparator || '.';
  }

  function render() {
    if (destroyed || !state.settings) return;
    const st = state.settings;
    const s = sep();
    const hasPin = Boolean(st.pinHash);
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    wrap.innerHTML = `
      <section class="group">
        <h2 class="group__title">${S.settings.booksGroup}</h2>
        ${state.books
          .map((b) => {
            const active = b.id === state.bookId;
            return `
              <div class="row book-row">
                <button type="button" class="book-row__select" data-book-select="${b.id}">
                  <span class="book-row__check">${active ? '✓' : ''}</span>
                  <span class="book-row__name">${escapeHtml(b.name)}</span>
                </button>
                <div class="book-row__actions">
                  <button type="button" class="mini-btn" data-book-rename="${b.id}">${S.settings.renameBook}</button>
                  ${state.books.length > 1 ? `<button type="button" class="mini-btn mini-btn--danger" data-book-del="${b.id}">${S.common.delete}</button>` : ''}
                </div>
              </div>
            `;
          })
          .join('')}
        <button type="button" class="row row--button" data-action="add-book">+ ${S.settings.addBook}</button>
      </section>

      <section class="group">
        <h2 class="group__title">${S.settings.basicGroup}</h2>
        <a class="row row--link" href="#muctieu"><span>${S.goals.title}</span><span class="row__value">›</span></a>
        <a class="row row--link" href="#dinhki"><span>${S.settings.recurringLink}</span><span class="row__value">›</span></a>
        <a class="row row--link" href="#danhmuc?returnHash=%23khac"><span>${S.categoryMgr.title}</span><span class="row__value">›</span></a>
        <div class="row">
          <label for="st-day-cutoff">${S.goals.dayCutoffLabel}</label>
          <input id="st-day-cutoff" class="set-time" type="time" data-setting-str="dayCutoff" value="${st.dayCutoff || '05:00'}" />
        </div>
        <button type="button" class="row row--link" data-action="initial-balance">
          <span>${S.settings.initialBalance}</span>
          <span class="row__value">${formatMoney(state.initialBalance, { sep: s })}</span>
        </button>
        <label class="row row--toggle">
          <span>${S.settings.showInitialBalance}</span>
          <input type="checkbox" data-setting-bool="showInitialBalanceOnReport" ${st.showInitialBalanceOnReport !== false ? 'checked' : ''} />
        </label>
        <label class="row row--toggle">
          <span>${S.settings.continuousEntry}</span>
          <input type="checkbox" data-setting-bool="continuousEntry" ${st.continuousEntry ? 'checked' : ''} />
        </label>
        <label class="row row--toggle">
          <span>${S.settings.calcKeyboard}</span>
          <input type="checkbox" data-setting-bool="useCalculatorKeyboard" ${st.useCalculatorKeyboard ? 'checked' : ''} />
        </label>
        <div class="row">
          <label for="st-month-start">${S.settings.monthStartDay}</label>
          <select id="st-month-start" class="set-select" data-setting-num="monthStartDay">
            ${Array.from({ length: 28 }, (_, i) => i + 1)
              .map((d) => `<option value="${d}" ${Number(st.monthStartDay) === d ? 'selected' : ''}>${d}</option>`)
              .join('')}
          </select>
        </div>
        <div class="row">
          <label for="st-year-start">${S.settings.yearStartMonth}</label>
          <select id="st-year-start" class="set-select" data-setting-num="yearStartMonth">
            ${Array.from({ length: 12 }, (_, i) => i + 1)
              .map((m) => `<option value="${m}" ${Number(st.yearStartMonth) === m ? 'selected' : ''}>${S.monthLabel(m)}</option>`)
              .join('')}
          </select>
        </div>
        <div class="row">
          <label for="st-cal-amount">${S.settings.calendarAmount}</label>
          <select id="st-cal-amount" class="set-select" data-setting-str="calendarAmount">
            <option value="both" ${st.calendarAmount === 'both' ? 'selected' : ''}>${S.settings.calAmountBoth}</option>
            <option value="in" ${st.calendarAmount === 'in' ? 'selected' : ''}>${S.settings.calAmountIn}</option>
            <option value="out" ${st.calendarAmount === 'out' ? 'selected' : ''}>${S.settings.calAmountOut}</option>
          </select>
        </div>
        <div class="row">
          <label for="st-first-day">${S.settings.firstDayOfWeek}</label>
          <select id="st-first-day" class="set-select" data-setting-num="firstDayOfWeek">
            ${S.weekdays.map((label, idx) => `<option value="${idx}" ${Number(st.firstDayOfWeek) === idx ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </div>
        <div class="row">
          <label for="st-cat-order">${S.settings.categoryOrder}</label>
          <select id="st-cat-order" class="set-select" data-setting-str="categoryOrder">
            <option value="custom" ${st.categoryOrder !== 'most_used' ? 'selected' : ''}>${S.settings.catOrderCustom}</option>
            <option value="most_used" ${st.categoryOrder === 'most_used' ? 'selected' : ''}>${S.settings.catOrderMostUsed}</option>
          </select>
        </div>
        <div class="row">
          <label for="st-startup">${S.settings.startupTab}</label>
          <select id="st-startup" class="set-select" data-setting-str="startupTab">
            ${Object.entries(S.tabs)
              .map(([k, label]) => `<option value="${k}" ${st.startupTab === k ? 'selected' : ''}>${label}</option>`)
              .join('')}
          </select>
        </div>
        <div class="row">
          <label for="st-default-kind">${S.settings.defaultInputKind}</label>
          <select id="st-default-kind" class="set-select" data-setting-str="defaultInputKind">
            <option value="out" ${st.defaultInputKind !== 'in' ? 'selected' : ''}>${S.input.expense}</option>
            <option value="in" ${st.defaultInputKind === 'in' ? 'selected' : ''}>${S.input.income}</option>
          </select>
        </div>
        <button type="button" class="row row--link" data-action="pin-manage">
          <span>${S.settings.pinLock}</span>
          <span class="row__value">${hasPin ? S.settings.pinOn : S.settings.pinOff}</span>
        </button>
        <label class="row row--toggle">
          <span>${S.settings.dailyReminder}</span>
          <input type="checkbox" id="st-reminder-toggle" ${st.dailyReminderEnabled ? 'checked' : ''} />
        </label>
        ${
          st.dailyReminderEnabled
            ? `<div class="row">
                <label for="st-reminder-time">${S.settings.reminderTime}</label>
                <input id="st-reminder-time" class="set-time" type="time" value="${st.dailyReminderTime || '21:00'}" />
              </div>`
            : ''
        }
        <button type="button" class="row row--danger" data-action="wipe-all">${S.settings.wipeAll}</button>
      </section>

      <section class="group">
        <h2 class="group__title">${S.settings.appearanceGroup}</h2>
        <div class="theme-picker">
          <p class="theme-picker__label">${S.settings.themeTitle}</p>
          <div class="theme-grid">
            ${THEMES.map((t) => {
              const active = t.id === (st.theme || 'monotone-black');
              return `
                <button type="button" class="theme-card ${active ? 'theme-card--active' : ''}" data-theme-pick="${t.id}" aria-pressed="${active}">
                  <span class="theme-card__swatch" style="background:${t.bg};border-color:${t.accent}">
                    <span class="theme-card__bar" style="background:${t.surface}"></span>
                    <span class="theme-card__dot" style="background:${t.accent}"></span>
                  </span>
                  <span class="theme-card__name">${escapeHtml(t.name)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
        <div class="row">
          <label for="st-sep">${S.settings.currencySep}</label>
          <select id="st-sep" class="set-select" data-setting-str="currencySeparator">
            <option value="." ${s === '.' ? 'selected' : ''}>${S.settings.sepDot}</option>
            <option value="," ${s === ',' ? 'selected' : ''}>${S.settings.sepComma}</option>
            <option value=" " ${s === ' ' ? 'selected' : ''}>${S.settings.sepSpace}</option>
          </select>
        </div>
      </section>

      <section class="group">
        <h2 class="group__title">${S.report.moreGroupTitle}</h2>
        <a class="row row--link" href="#baocao?view=annualBars"><span>${S.report.annualReportTitle}</span><span class="row__value">›</span></a>
        <a class="row row--link" href="#baocao?view=yearly"><span>${S.report.annualCategoryTitle}</span><span class="row__value">›</span></a>
        <a class="row row--link" href="#baocao?view=allTime"><span>${S.report.allTimeTableTitle}</span><span class="row__value">›</span></a>
        <a class="row row--link" href="#baocao?view=balance"><span>${S.report.balanceChange}</span><span class="row__value">›</span></a>
      </section>

      <section class="group">
        <h2 class="group__title">${S.settings.backupGroup}</h2>
        <button type="button" class="row row--button" data-action="export-json">${S.settings.exportJson}</button>
        ${canShare ? `<button type="button" class="row row--button" data-action="share-json">${S.settings.shareJson}</button>` : ''}
        <label class="row row--button" for="restore-json-input">
          <span>${S.settings.restoreJson}</span>
          <input id="restore-json-input" type="file" accept="application/json,.json" hidden />
        </label>
        <div class="csv-box">
          <p class="csv-box__title">${S.settings.exportCsv}</p>
          <div class="csv-box__dates">
            <label><span>${S.settings.csvFrom}</span><input id="csv-from" type="date" value="${state.csvFrom}" /></label>
            <label><span>${S.settings.csvTo}</span><input id="csv-to" type="date" value="${state.csvTo}" /></label>
          </div>
          <button type="button" class="btn btn--ghost csv-box__btn" data-action="export-csv">${S.settings.csvDownload}</button>
        </div>
      </section>

      <section class="group">
        <h2 class="group__title">${S.about}</h2>
        <div class="row"><span>${S.version}</span><span class="row__value">${APP_VERSION}</span></div>
        <button class="row row--button" id="btn-check-update" type="button">${S.checkUpdate}</button>
        <p class="hint" id="update-status" aria-live="polite"></p>
      </section>
    `;

    bindEvents();
  }

  function bindEvents() {
    // Sổ kế toán
    wrap.querySelectorAll('[data-book-select]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.bookSelect;
        if (id === state.bookId) return;
        await setActiveBookId(id);
        const target = state.books.find((b) => b.id === id);
        showToast(S.settings.bookSwitched(target?.name || ''));
        await loadAll();
      });
    });

    wrap.querySelector('[data-action="add-book"]').addEventListener('click', async () => {
      const name = await promptTextModal({
        title: S.settings.addBook,
        placeholder: S.settings.bookNamePlaceholder,
      });
      if (!name || !name.trim()) return;
      const created = await createBook(name.trim());
      await setActiveBookId(created.id);
      showToast(S.settings.bookCreated);
      await loadAll();
    });

    wrap.querySelectorAll('[data-book-rename]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const b = state.books.find((x) => x.id === btn.dataset.bookRename);
        if (!b) return;
        const name = await promptTextModal({ title: S.settings.renameBook, value: b.name });
        if (!name || !name.trim()) return;
        await renameBook(b.id, name.trim());
        showToast(S.settings.bookRenamed);
        await loadAll();
      });
    });

    wrap.querySelectorAll('[data-book-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const b = state.books.find((x) => x.id === btn.dataset.bookDel);
        if (!b) return;
        const ok = await confirmDialog({
          title: S.settings.confirmDeleteBookTitle,
          message: S.settings.confirmDeleteBookBody(b.name),
          confirmText: S.common.delete,
          cancelText: S.common.cancel,
          danger: true,
        });
        if (!ok || destroyed) return;
        await deleteBook(b.id);
        showToast(S.settings.bookDeleted);
        await loadAll();
      });
    });

    // Số dư ban đầu
    wrap.querySelector('[data-action="initial-balance"]').addEventListener('click', async () => {
      const raw = await promptTextModal({
        title: S.settings.initialBalance,
        value: state.initialBalance ? formatNumber(state.initialBalance, sep()) : '',
        inputMode: 'numeric',
        placeholder: '0',
      });
      if (raw === null) return;
      const val = parseMoney(raw);
      await setInitialBalance(state.bookId, val);
      state.initialBalance = val;
      showToast(S.settings.saved);
      render();
    });

    // Công tắc boolean
    wrap.querySelectorAll('[data-setting-bool]').forEach((el) => {
      el.addEventListener('change', async () => {
        const k = el.dataset.settingBool;
        state.settings[k] = el.checked;
        await setSetting(k, el.checked);
      });
    });

    // Select số & chuỗi
    wrap.querySelectorAll('[data-setting-num]').forEach((el) => {
      el.addEventListener('change', async () => {
        const k = el.dataset.settingNum;
        const v = Number(el.value);
        state.settings[k] = v;
        await setSetting(k, v);
        showToast(S.settings.saved);
      });
    });

    wrap.querySelectorAll('[data-setting-str]').forEach((el) => {
      el.addEventListener('change', async () => {
        const k = el.dataset.settingStr;
        state.settings[k] = el.value;
        await setSetting(k, el.value);
        showToast(S.settings.saved);
        if (k === 'currencySeparator') render();
      });
    });

    // Khóa PIN 4 số
    wrap.querySelector('[data-action="pin-manage"]').addEventListener('click', handlePinManage);

    // Thông báo nhắc hàng ngày
    wrap.querySelector('#st-reminder-toggle').addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      if (enabled && 'Notification' in window && Notification.permission === 'default') {
        try {
          const perm = await Notification.requestPermission();
          if (perm !== 'granted') showToast(S.settings.reminderDenied);
        } catch {
          // bỏ qua nếu môi trường không hỗ trợ
        }
      }
      state.settings.dailyReminderEnabled = enabled;
      await setSetting('dailyReminderEnabled', enabled);
      render();
    });

    const remTime = wrap.querySelector('#st-reminder-time');
    if (remTime) {
      remTime.addEventListener('change', async () => {
        state.settings.dailyReminderTime = remTime.value || '21:00';
        await setSetting('dailyReminderTime', state.settings.dailyReminderTime);
        showToast(S.settings.saved);
      });
    }

    // Xóa tất cả dữ liệu (xác nhận 2 bước)
    wrap.querySelector('[data-action="wipe-all"]').addEventListener('click', async () => {
      const step1 = await confirmDialog({
        title: S.settings.wipeStep1Title,
        message: S.settings.wipeStep1Body,
        confirmText: S.settings.wipeStep1Confirm,
        cancelText: S.common.cancel,
        danger: true,
      });
      if (!step1 || destroyed) return;
      const step2 = await confirmDialog({
        title: S.settings.wipeStep2Title,
        message: S.settings.wipeStep2Body,
        confirmText: S.settings.wipeStep2Confirm,
        cancelText: S.common.cancel,
        danger: true,
      });
      if (!step2 || destroyed) return;
      await clearAllData();
      applyTheme('monotone-black');
      showToast(S.settings.wipedDone);
      await loadAll();
    });

    // Đổi màu chủ đề (xem trước ngay)
    wrap.querySelectorAll('[data-theme-pick]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const themeId = btn.dataset.themePick;
        applyTheme(themeId);
        state.settings.theme = themeId;
        await setSetting('theme', themeId);
        render();
      });
    });

    // Xuất JSON
    wrap.querySelector('[data-action="export-json"]').addEventListener('click', async () => {
      const data = await exportBackupData();
      triggerFileDownload(makeBackupFilename(), JSON.stringify(data, null, 2), 'application/json');
      showToast(S.settings.backupExported);
    });

    // Chia sẻ Web Share (nếu hỗ trợ)
    const shareBtn = wrap.querySelector('[data-action="share-json"]');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const data = await exportBackupData();
        const filename = makeBackupFilename();
        const text = JSON.stringify(data, null, 2);
        try {
          const file = new File([text], filename, { type: 'application/json' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ title: S.appName, files: [file] });
            return;
          }
        } catch {
          // Dự phòng tải file
        }
        triggerFileDownload(filename, text, 'application/json');
        showToast(S.settings.backupExported);
      });
    }

    // Khôi phục JSON
    wrap.querySelector('#restore-json-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = parseBackupJson(text);
        const ok = await confirmDialog({
          title: S.settings.restorePreviewTitle,
          message: S.settings.restorePreviewBody(parsed.counts),
          confirmText: S.settings.restoreConfirm,
          cancelText: S.common.cancel,
          danger: true,
        });
        if (!ok || destroyed) return;
        await restoreBackupData(parsed);
        const freshSettings = await getAllSettings();
        applyTheme(freshSettings.theme || 'monotone-black');
        showToast(S.settings.restoreDone);
        await loadAll();
      } catch (err) {
        showToast(err.message || 'Lỗi khôi phục file.');
      }
    });

    // Xuất CSV theo khoảng ngày
    wrap.querySelector('#csv-from').addEventListener('change', (e) => { state.csvFrom = e.target.value; });
    wrap.querySelector('#csv-to').addEventListener('change', (e) => { state.csvTo = e.target.value; });
    wrap.querySelector('[data-action="export-csv"]').addEventListener('click', async () => {
      if (!state.csvFrom || !state.csvTo || state.csvFrom > state.csvTo) {
        showToast(S.datePicker.invalidDate);
        return;
      }
      const [txs, cats] = await Promise.all([
        getTransactionsByDateRange(state.bookId, state.csvFrom, state.csvTo),
        getCategories(state.bookId),
      ]);
      if (txs.length === 0) {
        showToast(S.settings.csvEmpty);
        return;
      }
      const csv = buildTransactionsCsv(txs, new Map(cats.map((c) => [c.id, c])));
      triggerFileDownload(`sothu-${state.csvFrom}_${state.csvTo}.csv`, csv, 'text/csv;charset=utf-8');
      showToast(S.search.exported);
    });

    // Kiểm tra cập nhật (giữ nguyên cơ chế Mốc 0)
    const btn = wrap.querySelector('#btn-check-update');
    const status = wrap.querySelector('#update-status');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      status.textContent = S.checking;
      status.textContent = await checkForUpdate();
      btn.disabled = false;
    });
  }

  async function handlePinManage() {
    const hasPin = Boolean(state.settings.pinHash);
    if (hasPin) {
      const disable = await confirmDialog({
        title: S.settings.pinLock,
        message: `${S.settings.pinOn}. ${S.settings.pinDisableBtn}?`,
        confirmText: S.settings.pinDisableBtn,
        cancelText: S.common.cancel,
        danger: true,
      });
      if (!disable || destroyed) return;
      state.settings.pinHash = '';
      await setSetting('pinHash', '');
      showToast(S.settings.pinRemoved);
      render();
      return;
    }

    const p1 = await promptTextModal({
      title: S.settings.pinSetPrompt,
      placeholder: '0000',
      inputMode: 'numeric',
    });
    if (p1 === null) return;
    if (!isValidPinFormat(p1)) {
      showToast(S.settings.pinInvalid);
      return;
    }
    const p2 = await promptTextModal({
      title: S.settings.pinConfirmPrompt,
      placeholder: '0000',
      inputMode: 'numeric',
    });
    if (p2 === null) return;
    if (p1.trim() !== p2.trim()) {
      showToast(S.settings.pinMismatch);
      return;
    }
    const h = await hashPin(p1.trim());
    state.settings.pinHash = h;
    await setSetting('pinHash', h);
    showToast(S.settings.pinSaved);
    render();
  }

  loadAll();

  return () => {
    destroyed = true;
  };
}
