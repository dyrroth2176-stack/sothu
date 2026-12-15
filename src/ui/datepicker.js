// Hộp chọn ngày (lưới tháng + đổi tháng/năm + chuyển kiểu gõ tay dd/mm/yyyy + HỦY/OK).
import { S } from '../lib/strings.js';
import {
  formatDateDMY,
  getDefaultDate,
  getMonthGrid,
  getOrderedWeekdaysShort,
  parseDateKey,
  parseDMY,
} from '../lib/dates.js';
import { openModal } from './modal.js';

/**
 * Mở hộp chọn ngày. Trả về Promise<string | null> (chuỗi YYYY-MM-DD hoặc null nếu hủy).
 */
export function openDatePicker({ value, firstDayOfWeek = 1, dayCutoff = '05:00' }) {
  return new Promise((resolve) => {
    const initial = parseDateKey(value) ? value : getDefaultDate(new Date(), dayCutoff);
    const initialDate = parseDateKey(initial);
    const todayKey = getDefaultDate(new Date(), dayCutoff);

    let selectedKey = initial;
    let viewYear = initialDate.getFullYear();
    let viewMonth = initialDate.getMonth() + 1; // 1..12
    let manualMode = false;
    let manualText = formatDateDMY(selectedKey);
    let manualError = '';

    const container = document.createElement('div');
    container.className = 'dp';

    const { close } = openModal({
      ariaLabel: S.datePicker.title,
      content: container,
      onClose: (result) => resolve(result || null),
    });

    const weekdays = getOrderedWeekdaysShort(firstDayOfWeek);

    function render() {
      const modeBtnLabel = manualMode ? S.datePicker.calendarMode : S.datePicker.manualMode;
      const bodyHtml = manualMode
        ? `
          <div class="dp__manual">
            <label class="dp__manual-label" for="dp-manual-input">${S.datePicker.manualLabel}</label>
            <input
              id="dp-manual-input"
              class="dp__manual-input"
              type="text"
              inputmode="numeric"
              placeholder="${S.datePicker.manualPlaceholder}"
              value="${manualText}"
              autocomplete="off"
            />
            <p class="dp__error" role="alert">${manualError}</p>
          </div>
        `
        : `
          <div class="dp__nav">
            <div class="dp__nav-group">
              <button type="button" class="dp__icon-btn" data-dp="prev-year" aria-label="${S.datePicker.prevYear}">«</button>
              <button type="button" class="dp__icon-btn" data-dp="prev-month" aria-label="${S.datePicker.prevMonth}">‹</button>
            </div>
            <div class="dp__month-label">${S.monthYear(viewMonth, viewYear)}</div>
            <div class="dp__nav-group">
              <button type="button" class="dp__icon-btn" data-dp="next-month" aria-label="${S.datePicker.nextMonth}">›</button>
              <button type="button" class="dp__icon-btn" data-dp="next-year" aria-label="${S.datePicker.nextYear}">»</button>
            </div>
          </div>
          <div class="dp__weekdays">
            ${weekdays
              .map((w) => {
                const cls = w.idx === 6 ? 'dp__wd--sat' : w.idx === 0 ? 'dp__wd--sun' : '';
                return `<span class="dp__wd ${cls}">${w.label}</span>`;
              })
              .join('')}
          </div>
          <div class="dp__grid">
            ${getMonthGrid(viewYear, viewMonth, firstDayOfWeek)
              .map((cell) => {
                const classes = ['dp__day'];
                if (!cell.inMonth) classes.push('dp__day--out');
                if (cell.dateKey === selectedKey) classes.push('dp__day--selected');
                if (cell.dateKey === todayKey) classes.push('dp__day--today');
                if (cell.weekday === 6) classes.push('dp__day--sat');
                if (cell.weekday === 0) classes.push('dp__day--sun');
                return `<button type="button" class="${classes.join(' ')}" data-date="${cell.dateKey}">${cell.day}</button>`;
              })
              .join('')}
          </div>
        `;

      container.innerHTML = `
        <div class="dp__header">
          <span class="dp__title">${S.datePicker.title}</span>
          <div class="dp__header-actions">
            <button type="button" class="dp__chip" data-dp="today">${S.datePicker.today}</button>
            <button type="button" class="dp__chip" data-dp="toggle-mode">${modeBtnLabel}</button>
          </div>
        </div>
        ${bodyHtml}
        <div class="modal__actions">
          <button type="button" class="btn btn--ghost" data-dp="cancel">${S.datePicker.cancel}</button>
          <button type="button" class="btn btn--primary" data-dp="ok">${S.datePicker.ok}</button>
        </div>
      `;

      bindEvents();
    }

    function bindEvents() {
      container.querySelector('[data-dp="today"]').addEventListener('click', () => {
        selectedKey = todayKey;
        const dt = parseDateKey(todayKey);
        viewYear = dt.getFullYear();
        viewMonth = dt.getMonth() + 1;
        manualText = formatDateDMY(todayKey);
        manualError = '';
        render();
      });

      container.querySelector('[data-dp="toggle-mode"]').addEventListener('click', () => {
        if (!manualMode) {
          manualText = formatDateDMY(selectedKey);
          manualError = '';
        } else {
          const parsed = parseDMY(manualText);
          if (parsed) {
            selectedKey = parsed;
            const dt = parseDateKey(parsed);
            viewYear = dt.getFullYear();
            viewMonth = dt.getMonth() + 1;
          }
        }
        manualMode = !manualMode;
        render();
        if (manualMode) {
          const input = container.querySelector('#dp-manual-input');
          input?.focus();
          input?.select();
        }
      });

      if (manualMode) {
        const input = container.querySelector('#dp-manual-input');
        input.addEventListener('input', (e) => {
          manualText = e.target.value;
          manualError = '';
          const errEl = container.querySelector('.dp__error');
          if (errEl) errEl.textContent = '';
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitOk();
          }
        });
      } else {
        container.querySelector('[data-dp="prev-month"]').addEventListener('click', () => {
          if (viewMonth === 1) {
            viewMonth = 12;
            viewYear -= 1;
          } else {
            viewMonth -= 1;
          }
          render();
        });
        container.querySelector('[data-dp="next-month"]').addEventListener('click', () => {
          if (viewMonth === 12) {
            viewMonth = 1;
            viewYear += 1;
          } else {
            viewMonth += 1;
          }
          render();
        });
        container.querySelector('[data-dp="prev-year"]').addEventListener('click', () => {
          viewYear -= 1;
          render();
        });
        container.querySelector('[data-dp="next-year"]').addEventListener('click', () => {
          viewYear += 1;
          render();
        });

        container.querySelectorAll('.dp__day').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedKey = btn.dataset.date;
            const dt = parseDateKey(selectedKey);
            viewYear = dt.getFullYear();
            viewMonth = dt.getMonth() + 1;
            manualText = formatDateDMY(selectedKey);
            render();
          });
        });
      }

      container.querySelector('[data-dp="cancel"]').addEventListener('click', () => close(null));
      container.querySelector('[data-dp="ok"]').addEventListener('click', submitOk);
    }

    function submitOk() {
      if (manualMode) {
        const parsed = parseDMY(manualText);
        if (!parsed) {
          manualError = S.datePicker.invalidDate;
          render();
          container.querySelector('#dp-manual-input')?.focus();
          return;
        }
        selectedKey = parsed;
      }
      close(selectedKey);
    }

    render();
  });
}
