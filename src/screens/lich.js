// Màn hình Lịch (Mốc 2: mục 4.2 đặc tả).
import { S } from '../lib/strings.js';
import {
  getActiveBookId,
  getAllSettings,
  getCategories,
  getTransactionsByDateRange,
  listTasks,
  toggleTaskDoneDate,
} from '../lib/db.js';
import { getTaskOccurrencesInRange, isTaskDoneOn } from '../lib/tasks.js';
import {
  formatMonthPeriodLabel,
  formatShortDateWithWeekday,
  getDefaultDate,
  getMonthGrid,
  getMonthPeriod,
  getOrderedWeekdaysShort,
  getPeriodForDate,
  isValidDateKey,
  shiftMonth,
} from '../lib/dates.js';
import { formatCompactMoney, formatMoney } from '../lib/money.js';
import { navigate } from '../router.js';
import { renderIconSvg } from '../ui/icons.js';
import { openMonthPicker } from '../ui/monthpicker.js';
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

function parseYM(str) {
  if (typeof str !== 'string') return null;
  const m = /^(\d{4})-(\d{2})$/.exec(str.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

// Mốc 6: tính tập các dateKey có việc trong kỳ + danh sách việc theo ngày.
async function getTasksForPeriod(startDate, endDate) {
  const all = await listTasks();
  const dots = new Set();
  const byDate = new Map();
  for (const task of all) {
    const occs = getTaskOccurrencesInRange(task, startDate, endDate);
    for (const d of occs) {
      dots.add(d);
      let list = byDate.get(d);
      if (!list) {
        list = [];
        byDate.set(d, list);
      }
      list.push(task);
    }
  }
  return { dots, byDate };
}

function renderDayTasksSlot(container, selectedDate, tasksByDate, onToggle) {
  const items = tasksByDate.get(selectedDate) || [];
  if (items.length === 0) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }
  container.hidden = false;
  container.innerHTML = `
    <h3 class="cal-day__tasks-title">${S.calendar.dayTasksTitle}</h3>
    <div class="cal-day__card">
      ${items
        .map((task) => {
          const done = isTaskDoneOn(task, selectedDate);
          return `
            <div class="task-row ${done ? 'task-row--done' : ''}">
              <button type="button" class="task-check ${done ? 'task-check--on' : ''}" data-cal-task-toggle="${task.id}" aria-pressed="${done}" aria-label="${escapeHtml(task.title)}">${done ? '✓' : ''}</button>
              <button type="button" class="task-row__body" data-cal-task-edit="${task.id}">
                <span class="task-row__title">${escapeHtml(task.title)}</span>
                ${!task.allDay && task.time ? `<span class="task-row__meta">${task.time}</span>` : ''}
              </button>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
  container.querySelectorAll('[data-cal-task-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => onToggle(btn.dataset.calTaskToggle));
  });
  container.querySelectorAll('[data-cal-task-edit]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('kehoach', { edit: btn.dataset.calTaskEdit }));
  });
}

export function renderLich(root, params) {
  let destroyed = false;

  const state = {
    bookId: null,
    settings: null,
    todayKey: '',
    year: 2026,
    month: 1,
    selectedDate: '',
    period: { start: '', end: '' },
    categoriesById: new Map(),
    transactions: [],
    byDate: new Map(),
    taskDots: new Set(),
    tasksByDate: new Map(),
    summary: { income: 0, expense: 0, total: 0 },
  };

  // Gắn nút tìm kiếm 🔍 lên thanh tiêu đề (tạm hiện toast ở Mốc 2, làm thật ở Mốc 5).
  const topbarActions = document.getElementById('topbar-actions');
  let searchBtn = null;
  if (topbarActions) {
    searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.className = 'topbar__action';
    searchBtn.id = 'btn-search';
    searchBtn.setAttribute('aria-label', S.calendar.search);
    searchBtn.innerHTML = renderIconSvg('search', 22);
    searchBtn.addEventListener('click', () => navigate('timkiem'));
    topbarActions.innerHTML = '';
    topbarActions.appendChild(searchBtn);
  }

  root.innerHTML = `
    <div class="lich" id="lich-screen">
      <section class="cal-bar">
        <button type="button" class="cal-bar__step" data-cal="prev-month" aria-label="${S.calendar.prevMonth}">‹</button>
        <button type="button" class="cal-bar__label" data-cal="pick-month" aria-label="${S.calendar.pickMonth}">
          <span data-cal-period-label></span>
          <span class="cal-bar__icon">${renderIconSvg('calendar', 18)}</span>
        </button>
        <button type="button" class="cal-bar__step" data-cal="next-month" aria-label="${S.calendar.nextMonth}">›</button>
      </section>

      <section class="cal-summary" aria-label="${S.calendar.total}">
        <div class="cal-summary__item">
          <span class="cal-summary__label">${S.calendar.income}</span>
          <span class="cal-summary__val cal-summary__val--in" data-cal-in>0₫</span>
        </div>
        <div class="cal-summary__item">
          <span class="cal-summary__label">${S.calendar.expense}</span>
          <span class="cal-summary__val cal-summary__val--out" data-cal-out>0₫</span>
        </div>
        <div class="cal-summary__item">
          <span class="cal-summary__label">${S.calendar.total}</span>
          <span class="cal-summary__val" data-cal-total>0₫</span>
        </div>
      </section>

      <section class="cal-card" data-cal-swipe>
        <div class="cal-weekdays" data-cal-weekdays></div>
        <div class="cal-grid" data-cal-grid></div>
      </section>

      <section class="cal-day">
        <div class="cal-day__head">
          <h2 class="cal-day__title" data-cal-day-title></h2>
          <span class="cal-day__total" data-cal-day-total></span>
        </div>
        <div class="cal-day__list" data-cal-day-list></div>
        <div class="cal-day__tasks" data-cal-day-tasks hidden></div>
      </section>
    </div>
  `;

  const periodLabelEl = root.querySelector('[data-cal-period-label]');
  const summaryInEl = root.querySelector('[data-cal-in]');
  const summaryOutEl = root.querySelector('[data-cal-out]');
  const summaryTotalEl = root.querySelector('[data-cal-total]');
  const weekdaysEl = root.querySelector('[data-cal-weekdays]');
  const gridEl = root.querySelector('[data-cal-grid]');
  const swipeArea = root.querySelector('[data-cal-swipe]');
  const dayTitleEl = root.querySelector('[data-cal-day-title]');
  const dayTotalEl = root.querySelector('[data-cal-day-total]');
  const dayListEl = root.querySelector('[data-cal-day-list]');
  const dayTasksEl = root.querySelector('[data-cal-day-tasks]');

  function sep() {
    return state.settings?.currencySeparator || '.';
  }

  function startDay() {
    return state.settings?.monthStartDay || 1;
  }

  function firstDayOfWeek() {
    return state.settings?.firstDayOfWeek ?? 1;
  }

  function calendarAmountMode() {
    return state.settings?.calendarAmount || 'both';
  }

  function updateUrlState() {
    const targetHash = `#lich?ym=${formatYM(state.year, state.month)}&date=${state.selectedDate}`;
    if (location.hash !== targetHash) {
      history.replaceState(null, '', targetHash);
    }
  }

  function aggregateTransactions(txs) {
    const byDate = new Map();
    let income = 0;
    let expense = 0;

    for (const tx of txs) {
      if (tx.kind === 'in') income += tx.amount;
      else expense += tx.amount;

      let bucket = byDate.get(tx.date);
      if (!bucket) {
        bucket = { income: 0, expense: 0, items: [] };
        byDate.set(tx.date, bucket);
      }
      if (tx.kind === 'in') bucket.income += tx.amount;
      else bucket.expense += tx.amount;
      bucket.items.push(tx);
    }

    return {
      byDate,
      summary: { income, expense, total: income - expense },
    };
  }

  function renderWeekdays() {
    const headers = getOrderedWeekdaysShort(firstDayOfWeek());
    weekdaysEl.innerHTML = headers
      .map((w) => {
        const cls = w.idx === 6 ? 'cal-wd--sat' : w.idx === 0 ? 'cal-wd--sun' : '';
        return `<span class="cal-wd ${cls}">${w.label}</span>`;
      })
      .join('');
  }

  function renderSummary() {
    const s = sep();
    summaryInEl.textContent = formatMoney(state.summary.income, { sep: s });
    summaryOutEl.textContent = formatMoney(state.summary.expense, { sep: s });
    summaryTotalEl.textContent = formatMoney(state.summary.total, { showSign: true, sep: s });
    summaryTotalEl.classList.toggle('cal-summary__val--in', state.summary.total > 0);
    summaryTotalEl.classList.toggle('cal-summary__val--out', state.summary.total < 0);
  }

  function renderGrid(direction = 0) {
    periodLabelEl.textContent = formatMonthPeriodLabel(state.year, state.month, startDay());
    const cells = getMonthGrid(state.year, state.month, firstDayOfWeek(), startDay());
    const mode = calendarAmountMode();

    gridEl.innerHTML = cells
      .map((cell) => {
        const classes = ['cal-cell'];
        if (!cell.inMonth) classes.push('cal-cell--out');
        if (cell.dateKey === state.todayKey) classes.push('cal-cell--today');
        if (cell.dateKey === state.selectedDate) classes.push('cal-cell--selected');
        if (cell.weekday === 6) classes.push('cal-cell--sat');
        if (cell.weekday === 0) classes.push('cal-cell--sun');

        const bucket = cell.inMonth ? state.byDate.get(cell.dateKey) : null;
        const showIn = bucket && bucket.income > 0 && (mode === 'both' || mode === 'in');
        const showOut = bucket && bucket.expense > 0 && (mode === 'both' || mode === 'out');
        const hasTaskDot = cell.inMonth && state.taskDots.has(cell.dateKey);

        return `
          <button
            type="button"
            class="${classes.join(' ')}"
            data-date="${cell.dateKey}"
            data-in-month="${cell.inMonth}"
            aria-pressed="${cell.dateKey === state.selectedDate}"
          >
            <span class="cal-cell__top">
              <span class="cal-cell__num">${cell.day}</span>
              ${hasTaskDot ? '<span class="cal-cell__dot" aria-hidden="true"></span>' : ''}
            </span>
            <span class="cal-cell__vals">
              ${showIn ? `<span class="cal-cell__amt cal-cell__amt--in">${formatCompactMoney(bucket.income)}</span>` : ''}
              ${showOut ? `<span class="cal-cell__amt cal-cell__amt--out">${formatCompactMoney(bucket.expense)}</span>` : ''}
            </span>
          </button>
        `;
      })
      .join('');

    if (direction !== 0) {
      gridEl.classList.remove('cal-grid--slide-left', 'cal-grid--slide-right');
      // Kích hoạt lại hiệu ứng chuyển mượt
      void gridEl.offsetWidth;
      gridEl.classList.add(direction > 0 ? 'cal-grid--slide-left' : 'cal-grid--slide-right');
    }
  }

  function renderDayList() {
    dayTitleEl.textContent = formatShortDateWithWeekday(state.selectedDate);
    const bucket = state.byDate.get(state.selectedDate);
    const items = bucket ? bucket.items : [];
    const s = sep();

    if (items.length === 0) {
      dayTotalEl.textContent = '';
      dayTotalEl.className = 'cal-day__total';
      dayListEl.innerHTML = `<p class="cal-day__empty">${S.calendar.emptyDay}</p>`;
    } else {
      const dayNet = bucket.income - bucket.expense;
      dayTotalEl.textContent = formatMoney(dayNet, { showSign: true, sep: s });
      dayTotalEl.className = `cal-day__total ${
        dayNet > 0 ? 'cal-day__total--in' : dayNet < 0 ? 'cal-day__total--out' : ''
      }`;

      dayListEl.innerHTML = `
        <div class="cal-day__card">
          ${items
            .map((tx) => {
              const cat = state.categoriesById.get(tx.catId);
              const catName = cat ? cat.name : S.input.unknownCategory;
              const catColor = cat ? cat.color : 'var(--text-dim)';
              const catIcon = cat ? cat.icon : 'tag';
              const isOut = tx.kind === 'out';
              const amountText = formatMoney(isOut ? -tx.amount : tx.amount, {
                showSign: true,
                sep: s,
              });
              return `
                <button type="button" class="tx-row" data-edit-tx="${tx.id}">
                  <span class="tx-row__icon" style="color:${catColor}">${renderIconSvg(catIcon, 20)}</span>
                  <span class="tx-row__main">
                    <span class="tx-row__cat">${escapeHtml(catName)}</span>
                    ${tx.note ? `<span class="tx-row__meta">${escapeHtml(tx.note)}</span>` : ''}
                  </span>
                  <span class="tx-row__amount ${isOut ? 'tx-row__amount--out' : 'tx-row__amount--in'}">${amountText}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      `;
    }

    renderDayTasksSlot(dayTasksEl, state.selectedDate, state.tasksByDate, async (taskId) => {
      await toggleTaskDoneDate(taskId, state.selectedDate);
      const taskInfo = await getTasksForPeriod(state.period.start, state.period.end);
      if (destroyed) return;
      state.taskDots = taskInfo.dots;
      state.tasksByDate = taskInfo.byDate;
      renderDayList();
    });
  }

  async function loadPeriod(year, month, { preferredDate = null, direction = 0 } = {}) {
    state.year = year;
    state.month = month;
    state.period = getMonthPeriod(year, month, startDay());

    // Chọn ngày phù hợp trong kỳ đang xem
    if (preferredDate && preferredDate >= state.period.start && preferredDate <= state.period.end) {
      state.selectedDate = preferredDate;
    } else if (state.todayKey >= state.period.start && state.todayKey <= state.period.end) {
      state.selectedDate = state.todayKey;
    } else {
      state.selectedDate = state.period.start;
    }

    const [txs, taskInfo] = await Promise.all([
      getTransactionsByDateRange(state.bookId, state.period.start, state.period.end),
      getTasksForPeriod(state.period.start, state.period.end),
    ]);
    if (destroyed) return;

    state.transactions = txs;
    state.taskDots = taskInfo.dots;
    state.tasksByDate = taskInfo.byDate;
    const agg = aggregateTransactions(txs);
    state.byDate = agg.byDate;
    state.summary = agg.summary;

    renderSummary();
    renderGrid(direction);
    renderDayList();
    updateUrlState();
  }

  async function stepMonth(delta) {
    const next = shiftMonth(state.year, state.month, delta);
    await loadPeriod(next.year, next.month, { direction: delta });
  }

  // Sự kiện nút thanh tháng
  root.querySelector('[data-cal="prev-month"]').addEventListener('click', () => stepMonth(-1));
  root.querySelector('[data-cal="next-month"]').addEventListener('click', () => stepMonth(1));
  root.querySelector('[data-cal="pick-month"]').addEventListener('click', async () => {
    const picked = await openMonthPicker({ year: state.year, month: state.month });
    if (!picked || destroyed) return;
    if (picked.year === state.year && picked.month === state.month) return;
    const dir = picked.year * 12 + picked.month > state.year * 12 + state.month ? 1 : -1;
    await loadPeriod(picked.year, picked.month, { direction: dir });
  });

  // Chọn ô ngày trên lưới
  gridEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('.cal-cell');
    if (!btn) return;
    const dateKey = btn.dataset.date;
    const inMonth = btn.dataset.inMonth === 'true';

    if (!inMonth) {
      const targetPeriod = getPeriodForDate(dateKey, startDay());
      if (targetPeriod) {
        const dir =
          targetPeriod.year * 12 + targetPeriod.month > state.year * 12 + state.month ? 1 : -1;
        await loadPeriod(targetPeriod.year, targetPeriod.month, {
          preferredDate: dateKey,
          direction: dir,
        });
      }
      return;
    }

    if (dateKey === state.selectedDate) return;
    state.selectedDate = dateKey;
    gridEl.querySelectorAll('.cal-cell').forEach((cell) => {
      const on = cell.dataset.date === dateKey;
      cell.classList.toggle('cal-cell--selected', on);
      cell.setAttribute('aria-pressed', String(on));
    });
    renderDayList();
    updateUrlState();
  });

  // Bấm một khoản -> mở Nhập vào chế độ sửa, lưu/xóa xong quay lại đúng tháng + ngày đang xem
  dayListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-edit-tx]');
    if (!btn) return;
    navigate('nhap', {
      edit: btn.dataset.editTx,
      returnTo: 'lich',
      ym: formatYM(state.year, state.month),
      date: state.selectedDate,
    });
  });

  // Vuốt trái/phải trên lưới để chuyển tháng
  let swipeStartX = 0;
  let swipeStartY = 0;
  let trackingSwipe = false;

  swipeArea.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      swipeStartX = e.touches[0].clientX;
      swipeStartY = e.touches[0].clientY;
      trackingSwipe = true;
    },
    { passive: true },
  );

  swipeArea.addEventListener(
    'touchend',
    (e) => {
      if (!trackingSwipe || e.changedTouches.length !== 1) return;
      trackingSwipe = false;
      const dx = e.changedTouches[0].clientX - swipeStartX;
      const dy = e.changedTouches[0].clientY - swipeStartY;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        stepMonth(dx < 0 ? 1 : -1);
      }
    },
    { passive: true },
  );

  async function init() {
    const [bookId, settings] = await Promise.all([getActiveBookId(), getAllSettings()]);
    if (destroyed) return;

    state.bookId = bookId;
    state.settings = settings;
    state.todayKey = getDefaultDate(new Date(), settings.dayCutoff);

    const allCats = await getCategories(bookId);
    if (destroyed) return;
    state.categoriesById = new Map(allCats.map((c) => [c.id, c]));

    renderWeekdays();

    const paramYM = parseYM(params?.get('ym'));
    const paramDate = params?.get('date');
    const validParamDate = isValidDateKey(paramDate) ? paramDate : null;

    let initialPeriod;
    if (paramYM) {
      initialPeriod = paramYM;
    } else if (validParamDate) {
      initialPeriod = getPeriodForDate(validParamDate, startDay());
    } else {
      initialPeriod = getPeriodForDate(state.todayKey, startDay());
    }

    await loadPeriod(initialPeriod.year, initialPeriod.month, {
      preferredDate: validParamDate || state.todayKey,
    });
  }

  init();

  return () => {
    destroyed = true;
    if (topbarActions && searchBtn && topbarActions.contains(searchBtn)) {
      searchBtn.remove();
    }
  };
}
