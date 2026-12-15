// Hộp chọn tháng (năm ở trên có mũi tên, lưới 12 tháng 3×4, nút BỎ QUA / OK).
import { S } from '../lib/strings.js';
import { openModal } from './modal.js';

/**
 * Mở hộp chọn tháng. Trả về Promise<{ year, month } | null> (month: 1..12).
 */
export function openMonthPicker({ year, month }) {
  return new Promise((resolve) => {
    let viewYear = year;
    let selectedYear = year;
    let selectedMonth = month;

    const container = document.createElement('div');
    container.className = 'mp';

    const { close } = openModal({
      ariaLabel: S.monthPicker.title,
      content: container,
      onClose: (result) => resolve(result || null),
    });

    function render() {
      const monthsHtml = Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        const active = viewYear === selectedYear && m === selectedMonth;
        return `<button type="button" class="mp__month ${active ? 'mp__month--selected' : ''}" data-month="${m}" aria-pressed="${active}">${S.monthLabel(m)}</button>`;
      }).join('');

      container.innerHTML = `
        <div class="mp__header">
          <span class="mp__title">${S.monthPicker.title}</span>
        </div>
        <div class="mp__year-nav">
          <button type="button" class="dp__icon-btn" data-mp="prev-year" aria-label="${S.monthPicker.prevYear}">‹</button>
          <span class="mp__year-label" data-mp-year>${viewYear}</span>
          <button type="button" class="dp__icon-btn" data-mp="next-year" aria-label="${S.monthPicker.nextYear}">›</button>
        </div>
        <div class="mp__grid">${monthsHtml}</div>
        <div class="modal__actions">
          <button type="button" class="btn btn--ghost" data-mp="cancel">${S.monthPicker.cancel}</button>
          <button type="button" class="btn btn--primary" data-mp="ok">${S.monthPicker.ok}</button>
        </div>
      `;

      container.querySelector('[data-mp="prev-year"]').addEventListener('click', () => {
        viewYear -= 1;
        render();
      });
      container.querySelector('[data-mp="next-year"]').addEventListener('click', () => {
        viewYear += 1;
        render();
      });
      container.querySelectorAll('[data-month]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedYear = viewYear;
          selectedMonth = Number(btn.dataset.month);
          render();
        });
      });
      container.querySelector('[data-mp="cancel"]').addEventListener('click', () => close(null));
      container.querySelector('[data-mp="ok"]').addEventListener('click', () =>
        close({ year: selectedYear, month: selectedMonth }),
      );
    }

    render();
  });
}
