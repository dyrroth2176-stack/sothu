// Màn hình Kế hoạch & Nhắc việc (Mốc 6: mục 5.1 đặc tả).
import { S } from '../lib/strings.js';
import {
  addTransaction,
  deleteTask,
  getActiveBookId,
  getAllSettings,
  getCategories,
  getTask,
  getTransactionsByDateRange,
  listTasks,
  saveTask,
  setSetting,
  toggleTaskDoneDate,
} from '../lib/db.js';
import { addDays, formatShortDateWithWeekday, getDefaultDate, toDateKey } from '../lib/dates.js';
import { formatCompactMoney, formatMoney, parseMoney } from '../lib/money.js';
import { computeDailyGoalProgress, findWorkCategoryIds } from '../lib/goals.js';
import {
  DEFAULT_TASK_LABELS,
  getOverdueInstances,
  getTaskOccurrencesInRange,
  isTaskDoneOn,
  parseQuickTask,
} from '../lib/tasks.js';
import { buildGoogleCalendarUrl, buildTaskIcs } from '../lib/ics.js';
import { triggerFileDownload } from '../lib/backup.js';
import { renderIconSvg } from '../ui/icons.js';
import { confirmDialog, openModal } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const REMIND_OPTIONS = [
  { min: 0, label: () => S.tasks.rem0 },
  { min: 10, label: () => S.tasks.rem10 },
  { min: 30, label: () => S.tasks.rem30 },
  { min: 60, label: () => S.tasks.rem60 },
  { min: 1440, label: () => S.tasks.rem1440 },
];

export function renderKehoach(root, params) {
  let destroyed = false;

  const state = {
    bookId: null,
    settings: null,
    workCatId: null,
    workCatIds: new Set(),
    todayTxs: [],
    workDateKey: toDateKey(new Date()),
    todayKey: toDateKey(new Date()),
    view: 'today', // today | upcoming | all | done
    query: '',
    labelFilter: '',
    availableLabels: [...DEFAULT_TASK_LABELS],
    tasks: [],
    mode: 'list', // list | form
    editing: null,
    form: null,
    dirty: false,
  };

  root.innerHTML = `<div class="kehoach" id="kehoach-screen"></div>`;
  const wrap = root.querySelector('#kehoach-screen');

  function syncDirty() {
    if (state.mode === 'form' && state.dirty) wrap.setAttribute('data-dirty', 'true');
    else wrap.removeAttribute('data-dirty');
  }

  async function loadTasks() {
    const [bookId, tasks, settings] = await Promise.all([
      getActiveBookId(),
      listTasks(),
      getAllSettings(),
    ]);
    if (destroyed) return;
    state.bookId = bookId;
    state.settings = settings;
    state.workDateKey = getDefaultDate(new Date(), settings.dayCutoff);
    state.tasks = tasks;

    const [cats, todayTxs] = await Promise.all([
      getCategories(bookId),
      getTransactionsByDateRange(bookId, state.workDateKey, state.workDateKey),
    ]);
    if (destroyed) return;
    state.workCatIds = findWorkCategoryIds(cats);
    state.workCatId = [...state.workCatIds][0] || null;
    state.todayTxs = todayTxs;

    const savedLabels = Array.isArray(settings.taskLabels) ? settings.taskLabels : DEFAULT_TASK_LABELS;
    const merged = new Set([...DEFAULT_TASK_LABELS, ...savedLabels]);
    for (const t of tasks) {
      for (const l of t.labels || []) merged.add(l);
    }
    state.availableLabels = [...merged];
    render();
  }

  async function addQuickWorkIncome(amount) {
    if (!state.workCatId) {
      showToast(S.goals.noWorkCategory);
      return;
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      showToast(S.input.invalidAmount);
      return;
    }
    await addTransaction({
      bookId: state.bookId,
      kind: 'in',
      date: state.workDateKey,
      amount,
      catId: state.workCatId,
      note: '',
    });
    const sep = state.settings?.currencySeparator || '.';
    showToast(S.goals.quickWorkSaved(formatMoney(amount, { sep })));
    await loadTasks();
  }

  function openQuickWorkPrompt() {
    const html = `
      <h2 class="modal__title">${S.goals.quickWorkPrompt}</h2>
      <input id="qw-amount" class="dp__manual-input" type="text" inputmode="numeric" placeholder="0" autocomplete="off" />
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-qw="cancel">${S.common.cancel}</button>
        <button type="button" class="btn btn--primary" data-qw="ok">${S.common.ok}</button>
      </div>
    `;
    const { dialog, close } = openModal({ ariaLabel: S.goals.quickWorkPrompt, content: html });
    const inp = dialog.querySelector('#qw-amount');
    inp.focus();
    const submit = async () => {
      const val = parseMoney(inp.value);
      if (val <= 0) {
        showToast(S.input.invalidAmount);
        return;
      }
      close();
      await addQuickWorkIncome(val);
    };
    dialog.querySelector('[data-qw="cancel"]').addEventListener('click', () => close());
    dialog.querySelector('[data-qw="ok"]').addEventListener('click', submit);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  }

  function renderTodayFinanceHtml() {
    if (state.view !== 'today' || !state.settings) return '';
    const sep = state.settings.currencySeparator || '.';
    const daily = computeDailyGoalProgress({
      transactions: state.todayTxs,
      workCatIds: state.workCatIds,
      dateKey: state.workDateKey,
      dailyGoal: Number(state.settings.dailyGoal) || 300000,
      mode: state.settings.dailyGoalMode || 'work',
    });
    const presets = Array.isArray(state.settings.quickWorkPresets) && state.settings.quickWorkPresets.length >= 2
      ? state.settings.quickWorkPresets
      : [50000, 100000];

    return `
      <section class="today-fin">
        <div class="today-fin__top">
          <span class="today-fin__goal">${S.goals.todaySummary(formatCompactMoney(daily.achieved), formatCompactMoney(daily.target))}</span>
          <a class="today-fin__more" href="#muctieu">${S.goals.moreGoalsBtn}</a>
        </div>
        <div class="bg-bar bg-bar--sm"><div class="bg-bar__fill" style="width:${Math.min(100, daily.percent)}%"></div></div>
        <div class="bg-meta-row">
          <span>${S.goals.todayIncome}: <strong class="rep-val--in">${formatMoney(daily.todayIncome, { sep })}</strong></span>
          <span>${S.goals.todayExpense}: <strong class="rep-val--out">${formatMoney(daily.todayExpense, { sep })}</strong></span>
        </div>
        <div class="today-fin__actions">
          <button type="button" class="quick-work-btn quick-work-btn--main" data-qw-open>${S.goals.quickWorkBtn}</button>
          <button type="button" class="quick-work-btn" data-qw-preset="${presets[0]}">+${formatCompactMoney(presets[0])}</button>
          <button type="button" class="quick-work-btn" data-qw-preset="${presets[1]}">+${formatCompactMoney(presets[1])}</button>
        </div>
      </section>
    `;
  }

  function matchesFilter(task) {
    if (state.labelFilter && !(task.labels || []).includes(state.labelFilter)) return false;
    const q = state.query.trim().toLowerCase();
    if (!q) return true;
    return (
      (task.title || '').toLowerCase().includes(q) ||
      (task.notes || '').toLowerCase().includes(q) ||
      (task.labels || []).some((l) => l.toLowerCase().includes(q))
    );
  }

  function buildViewGroups() {
    const filtered = state.tasks.filter(matchesFilter);
    const today = state.todayKey;

    if (state.view === 'done') {
      const doneItems = [];
      for (const t of filtered) {
        for (const d of t.doneDates || []) {
          doneItems.push({ task: t, date: d, done: true, overdue: false });
        }
      }
      doneItems.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
      return groupInstances(doneItems);
    }

    if (state.view === 'today') {
      const overdue = getOverdueInstances(filtered, today).map((i) => ({ ...i, done: false }));
      const todayItems = [];
      for (const t of filtered) {
        const occs = getTaskOccurrencesInRange(t, today, today);
        for (const d of occs) {
          todayItems.push({ task: t, date: d, done: isTaskDoneOn(t, d), overdue: false });
        }
      }
      todayItems.sort((a, b) => Number(a.done) - Number(b.done) || (a.task.time || '99').localeCompare(b.task.time || '99'));
      return groupInstances([...overdue, ...todayItems]);
    }

    if (state.view === 'upcoming') {
      const end = addDays(today, 30);
      const items = [];
      for (const t of filtered) {
        const occs = getTaskOccurrencesInRange(t, today, end);
        for (const d of occs) {
          if (!isTaskDoneOn(t, d)) {
            items.push({ task: t, date: d, done: false, overdue: false });
          }
        }
      }
      items.sort((a, b) => (a.date === b.date ? (a.task.time || '99').localeCompare(b.task.time || '99') : a.date < b.date ? -1 : 1));
      return groupInstances(items);
    }

    // 'all': mỗi việc hiện 1 lần đại diện (ngày gốc hoặc lần kế tiếp chưa xong)
    const allItems = filtered.map((t) => {
      const done = isTaskDoneOn(t, t.date);
      return { task: t, date: t.date, done, overdue: !done && t.date < today };
    });
    allItems.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1));
    return groupInstances(allItems);
  }

  function groupInstances(instances) {
    const groups = [];
    const map = new Map();
    for (const inst of instances) {
      let g = map.get(inst.date);
      if (!g) {
        g = { date: inst.date, overdue: inst.overdue, items: [] };
        map.set(inst.date, g);
        groups.push(g);
      }
      g.items.push(inst);
    }
    return groups;
  }

  function openForm(task = null, preset = null) {
    state.mode = 'form';
    state.editing = task;
    state.dirty = false;
    state.form = {
      title: task?.title ?? preset?.title ?? '',
      notes: task?.notes ?? '',
      date: task?.date ?? preset?.date ?? state.todayKey,
      allDay: task ? Boolean(task.allDay) : (preset ? Boolean(preset.allDay) : true),
      time: task?.time ?? preset?.time ?? '18:00',
      durationMin: task?.durationMin ?? 60,
      labels: Array.isArray(task?.labels) ? [...task.labels] : (preset?.labels ? [...preset.labels] : []),
      priority: task?.priority || 'normal',
      repeatFreq: task?.repeat?.freq || 'none',
      repeatInterval: task?.repeat?.interval || 2,
      repeatWeekdays: Array.isArray(task?.repeat?.weekdays) ? [...task.repeat.weekdays] : [1, 3, 5],
      repeatUntil: task?.repeat?.until || '',
      remindBefore: Array.isArray(task?.remindBefore) ? [...task.remindBefore] : [],
    };
    render();
  }

  function openQuickAddModal() {
    const html = `
      <h2 class="modal__title">${S.tasks.createTitle}</h2>
      <input id="qa-input" class="dp__manual-input" type="text" placeholder="${S.tasks.quickPlaceholder}" autocomplete="off" />
      <p class="hint" style="padding:6px 0 0">Ví dụ: <code>gym 18h</code>, <code>nộp báo cáo ngày mai 9h</code></p>
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-qa="full">${S.tasks.fullFormBtn}</button>
        <button type="button" class="btn btn--primary" data-qa="save">${S.tasks.quickAddBtn}</button>
      </div>
    `;
    const { dialog, close } = openModal({
      ariaLabel: S.tasks.createTitle,
      content: html,
    });
    const input = dialog.querySelector('#qa-input');
    input.focus();

    async function doQuickSave() {
      const parsed = parseQuickTask(input.value, state.todayKey);
      if (!parsed) {
        showToast(S.tasks.titleRequired);
        return;
      }
      await saveTask({
        ...parsed,
        durationMin: parsed.allDay ? null : 60,
        remindBefore: parsed.allDay ? [] : [30],
      });
      close();
      showToast(S.tasks.saved);
      await loadTasks();
    }

    dialog.querySelector('[data-qa="save"]').addEventListener('click', doQuickSave);
    dialog.querySelector('[data-qa="full"]').addEventListener('click', () => {
      const parsed = parseQuickTask(input.value, state.todayKey);
      close();
      openForm(null, parsed);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        doQuickSave();
      }
    });
  }

  function renderList() {
    const groups = buildViewGroups();

    wrap.innerHTML = `
      <div id="today-finance-slot">${renderTodayFinanceHtml()}</div>

      <div class="seg seg--4" role="tablist">
        <button type="button" role="tab" class="seg__btn ${state.view === 'today' ? 'seg__btn--active' : ''}" data-kh-view="today">${S.tasks.viewToday}</button>
        <button type="button" role="tab" class="seg__btn ${state.view === 'upcoming' ? 'seg__btn--active' : ''}" data-kh-view="upcoming">${S.tasks.viewUpcoming}</button>
        <button type="button" role="tab" class="seg__btn ${state.view === 'all' ? 'seg__btn--active' : ''}" data-kh-view="all">${S.tasks.viewAll}</button>
        <button type="button" role="tab" class="seg__btn ${state.view === 'done' ? 'seg__btn--active' : ''}" data-kh-view="done">${S.tasks.viewDone}</button>
      </div>

      <div class="kh-filter-bar">
        <input id="kh-search" class="kh-search" type="search" placeholder="${S.tasks.searchPlaceholder}" value="${escapeHtml(state.query)}" />
        <div class="kh-chips">
          <button type="button" class="kh-chip ${state.labelFilter === '' ? 'kh-chip--on' : ''}" data-kh-label="">${S.tasks.allLabels}</button>
          ${state.availableLabels
            .map(
              (lb) =>
                `<button type="button" class="kh-chip ${state.labelFilter === lb ? 'kh-chip--on' : ''}" data-kh-label="${escapeHtml(lb)}">${escapeHtml(lb)}</button>`,
            )
            .join('')}
        </div>
      </div>

      <div class="kh-groups">
        ${
          groups.length === 0
            ? `<p class="cal-day__empty">${S.tasks.empty}</p>`
            : groups
                .map(
                  (g) => `
                  <section class="kh-group">
                    <div class="kh-group__head">
                      <span>${formatShortDateWithWeekday(g.date)}</span>
                      ${g.overdue ? `<span class="kh-badge kh-badge--overdue">${S.tasks.overdue}</span>` : ''}
                    </div>
                    <div class="cal-day__card">
                      ${g.items
                        .map(({ task, date, done, overdue }) => {
                          const repBadge = S.tasks.repeatBadge(task.repeat);
                          return `
                            <div class="task-row ${done ? 'task-row--done' : ''}">
                              <button
                                type="button"
                                class="task-check ${done ? 'task-check--on' : ''}"
                                data-task-toggle="${task.id}"
                                data-task-date="${date}"
                                aria-pressed="${done}"
                                aria-label="${escapeHtml(task.title)}"
                              >${done ? '✓' : ''}</button>
                              <button type="button" class="task-row__body" data-task-edit="${task.id}">
                                <span class="task-row__title">
                                  ${task.priority === 'high' ? '<span class="task-prio task-prio--high">!</span>' : ''}
                                  ${escapeHtml(task.title)}
                                </span>
                                <span class="task-row__meta">
                                  ${!task.allDay && task.time ? `<span>${task.time}</span>` : ''}
                                  ${overdue ? `<span class="kh-badge kh-badge--overdue">${S.tasks.overdue}</span>` : ''}
                                  ${repBadge ? `<span class="kh-badge">${repBadge}</span>` : ''}
                                  ${(task.labels || []).map((l) => `<span class="kh-badge">#${escapeHtml(l)}</span>`).join('')}
                                </span>
                              </button>
                            </div>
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

      <button type="button" class="fab" id="kh-fab" aria-label="${S.tasks.fabAria}">+</button>
    `;

    wrap.querySelectorAll('[data-kh-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.view = btn.dataset.khView;
        render();
      });
    });

    const searchEl = wrap.querySelector('#kh-search');
    searchEl.addEventListener('input', (e) => {
      state.query = e.target.value;
      const pos = searchEl.selectionStart;
      render();
      const next = wrap.querySelector('#kh-search');
      next?.focus();
      next?.setSelectionRange(pos, pos);
    });

    wrap.querySelectorAll('[data-kh-label]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.labelFilter = btn.dataset.khLabel;
        render();
      });
    });

    wrap.querySelectorAll('[data-task-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await toggleTaskDoneDate(btn.dataset.taskToggle, btn.dataset.taskDate);
        await loadTasks();
      });
    });

    wrap.querySelectorAll('[data-task-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = state.tasks.find((t) => t.id === btn.dataset.taskEdit);
        if (found) openForm(found);
      });
    });

    wrap.querySelector('#kh-fab').addEventListener('click', openQuickAddModal);

    wrap.querySelector('[data-qw-open]')?.addEventListener('click', openQuickWorkPrompt);
    wrap.querySelectorAll('[data-qw-preset]').forEach((btn) => {
      btn.addEventListener('click', () => addQuickWorkIncome(Number(btn.dataset.qwPreset)));
    });
  }

  function buildTaskFromForm() {
    const f = state.form;
    let repeat = null;
    if (f.repeatFreq !== 'none') {
      repeat = {
        freq: f.repeatFreq,
        interval: f.repeatFreq === 'every_n_days' ? Math.max(2, Number(f.repeatInterval) || 2) : 1,
        ...(f.repeatFreq === 'weekly' ? { weekdays: f.repeatWeekdays } : {}),
        ...(f.repeatUntil ? { until: f.repeatUntil } : {}),
      };
    }
    return {
      id: state.editing?.id,
      title: f.title.trim(),
      notes: f.notes.trim(),
      date: f.date,
      allDay: f.allDay,
      time: f.allDay ? '' : f.time,
      durationMin: f.allDay ? null : Math.max(15, Number(f.durationMin) || 60),
      labels: f.labels,
      priority: f.priority,
      repeat,
      remindBefore: f.remindBefore,
      doneDates: state.editing?.doneDates || [],
    };
  }

  function renderForm() {
    const f = state.form;
    const isEdit = state.editing !== null;
    const previewTask = buildTaskFromForm();
    const gcalUrl = previewTask.title && previewTask.date ? buildGoogleCalendarUrl(previewTask) : '';

    wrap.innerHTML = `
      <div class="rep-detail-head">
        <button type="button" class="rep-back" data-tf="cancel">‹ ${S.report.back}</button>
        <span class="rep-detail-head__title">${isEdit ? S.tasks.editTitle : S.tasks.createTitle}</span>
        <span></span>
      </div>

      <section class="form-card kh-form">
        <div class="field">
          <label class="field__label" for="tf-title">${S.tasks.titleLabel}</label>
          <input id="tf-title" class="field__input" type="text" placeholder="${S.tasks.titlePlaceholder}" value="${escapeHtml(f.title)}" />
        </div>
        <div class="field">
          <label class="field__label" for="tf-notes">${S.tasks.notesLabel}</label>
          <input id="tf-notes" class="field__input" type="text" placeholder="${S.tasks.notesPlaceholder}" value="${escapeHtml(f.notes)}" />
        </div>
        <div class="field">
          <label class="field__label" for="tf-date">${S.tasks.dateLabel}</label>
          <input id="tf-date" class="field__input" type="date" value="${f.date}" />
        </div>
        <label class="row row--toggle">
          <span>${S.tasks.allDayLabel}</span>
          <input id="tf-allday" type="checkbox" ${f.allDay ? 'checked' : ''} />
        </label>
        ${
          !f.allDay
            ? `<div class="field">
                <label class="field__label" for="tf-time">${S.tasks.timeLabel}</label>
                <input id="tf-time" class="field__input" type="time" value="${f.time || '18:00'}" />
              </div>
              <div class="field">
                <label class="field__label" for="tf-dur">${S.tasks.durationLabel}</label>
                <input id="tf-dur" class="field__input" type="number" min="15" step="15" value="${f.durationMin || 60}" />
              </div>`
            : ''
        }
        <div class="field">
          <label class="field__label" for="tf-prio">${S.tasks.priorityLabel}</label>
          <select id="tf-prio" class="dk-select">
            <option value="low" ${f.priority === 'low' ? 'selected' : ''}>${S.tasks.prioLow}</option>
            <option value="normal" ${f.priority === 'normal' ? 'selected' : ''}>${S.tasks.prioNormal}</option>
            <option value="high" ${f.priority === 'high' ? 'selected' : ''}>${S.tasks.prioHigh}</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="tf-repeat">${S.tasks.repeatLabel}</label>
          <select id="tf-repeat" class="dk-select">
            <option value="none" ${f.repeatFreq === 'none' ? 'selected' : ''}>${S.tasks.repNone}</option>
            <option value="daily" ${f.repeatFreq === 'daily' ? 'selected' : ''}>${S.tasks.repDaily}</option>
            <option value="every_n_days" ${f.repeatFreq === 'every_n_days' ? 'selected' : ''}>${S.tasks.repEveryN}</option>
            <option value="weekly" ${f.repeatFreq === 'weekly' ? 'selected' : ''}>${S.tasks.repWeekly}</option>
            <option value="monthly" ${f.repeatFreq === 'monthly' ? 'selected' : ''}>${S.tasks.repMonthly}</option>
          </select>
        </div>
        ${
          f.repeatFreq === 'every_n_days'
            ? `<div class="field">
                <label class="field__label" for="tf-interval">${S.tasks.repIntervalLabel}</label>
                <input id="tf-interval" class="field__input" type="number" min="2" max="90" value="${f.repeatInterval}" />
              </div>`
            : ''
        }
        ${
          f.repeatFreq === 'weekly'
            ? `<div class="field field--stack">
                <span class="field__label">${S.recurring.weekdaysLabel}</span>
                <div class="dk-weekdays">
                  ${[1, 2, 3, 4, 5, 6, 0]
                    .map((w) => `<button type="button" class="dk-wd-btn ${f.repeatWeekdays.includes(w) ? 'dk-wd-btn--on' : ''}" data-tf-wd="${w}">${S.weekdaysShort[w]}</button>`)
                    .join('')}
                </div>
              </div>`
            : ''
        }
        ${
          f.repeatFreq !== 'none'
            ? `<div class="field">
                <label class="field__label" for="tf-until">${S.tasks.repUntilLabel}</label>
                <input id="tf-until" class="field__input" type="date" value="${f.repeatUntil}" />
              </div>`
            : ''
        }
      </section>

      <section class="kh-box">
        <span class="kh-box__title">${S.tasks.labelsLabel}</span>
        <div class="kh-chips">
          ${state.availableLabels
            .map((lb) => {
              const on = f.labels.includes(lb);
              return `<button type="button" class="kh-chip ${on ? 'kh-chip--on' : ''}" data-tf-label="${escapeHtml(lb)}">${escapeHtml(lb)}</button>`;
            })
            .join('')}
        </div>
        <div class="kh-add-label">
          <input id="tf-new-label" class="field__input" type="text" placeholder="${S.tasks.addLabelPlaceholder}" />
          <button type="button" class="mini-btn" data-tf="add-label">${S.tasks.addLabelBtn}</button>
        </div>
      </section>

      <section class="kh-box">
        <span class="kh-box__title">${S.tasks.remindLabel}</span>
        <div class="kh-chips">
          ${REMIND_OPTIONS.map((opt) => {
            const on = f.remindBefore.includes(opt.min);
            return `<button type="button" class="kh-chip ${on ? 'kh-chip--on' : ''}" data-tf-rem="${opt.min}">${opt.label()}</button>`;
          }).join('')}
        </div>
      </section>

      ${
        previewTask.title
          ? `<section class="kh-box">
              <span class="kh-box__title">${S.tasks.calendarSyncTitle}</span>
              <div class="kh-sync-btns">
                <a class="btn btn--ghost kh-sync-btn" href="${escapeHtml(gcalUrl)}" target="_blank" rel="noopener noreferrer">${S.tasks.addGoogleCal}</a>
                <button type="button" class="btn btn--ghost kh-sync-btn" data-tf="download-ics">${S.tasks.downloadIcs}</button>
              </div>
            </section>`
          : ''
      }

      <div class="submit-bar">
        ${isEdit ? `<button type="button" class="btn btn--danger submit-bar__delete" data-tf="delete">${S.tasks.deleteBtn}</button>` : ''}
        <button type="button" class="btn btn--primary submit-bar__save" data-tf="save">${S.tasks.save}</button>
      </div>
    `;

    wrap.querySelector('[data-tf="cancel"]').addEventListener('click', () => {
      state.mode = 'list';
      state.dirty = false;
      syncDirty();
      render();
    });
    wrap.querySelector('#tf-title').addEventListener('input', (e) => { f.title = e.target.value; state.dirty = true; syncDirty(); });
    wrap.querySelector('#tf-notes').addEventListener('input', (e) => { f.notes = e.target.value; state.dirty = true; syncDirty(); });
    wrap.querySelector('#tf-date').addEventListener('change', (e) => { f.date = e.target.value; state.dirty = true; render(); });
    wrap.querySelector('#tf-allday').addEventListener('change', (e) => { f.allDay = e.target.checked; state.dirty = true; render(); });
    wrap.querySelector('#tf-time')?.addEventListener('change', (e) => { f.time = e.target.value; state.dirty = true; syncDirty(); });
    wrap.querySelector('#tf-dur')?.addEventListener('input', (e) => { f.durationMin = Number(e.target.value) || 60; state.dirty = true; syncDirty(); });
    wrap.querySelector('#tf-prio').addEventListener('change', (e) => { f.priority = e.target.value; state.dirty = true; syncDirty(); });
    wrap.querySelector('#tf-repeat').addEventListener('change', (e) => { f.repeatFreq = e.target.value; state.dirty = true; render(); });
    wrap.querySelector('#tf-interval')?.addEventListener('input', (e) => { f.repeatInterval = Number(e.target.value) || 2; state.dirty = true; syncDirty(); });
    wrap.querySelector('#tf-until')?.addEventListener('change', (e) => { f.repeatUntil = e.target.value; state.dirty = true; syncDirty(); });

    wrap.querySelectorAll('[data-tf-wd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = Number(btn.dataset.tfWd);
        if (f.repeatWeekdays.includes(w)) {
          if (f.repeatWeekdays.length > 1) f.repeatWeekdays = f.repeatWeekdays.filter((x) => x !== w);
        } else {
          f.repeatWeekdays.push(w);
        }
        state.dirty = true;
        render();
      });
    });

    wrap.querySelectorAll('[data-tf-label]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lb = btn.dataset.tfLabel;
        if (f.labels.includes(lb)) f.labels = f.labels.filter((x) => x !== lb);
        else f.labels.push(lb);
        state.dirty = true;
        render();
      });
    });

    wrap.querySelector('[data-tf="add-label"]').addEventListener('click', async () => {
      const inp = wrap.querySelector('#tf-new-label');
      const val = inp.value.trim();
      if (!val) return;
      if (!state.availableLabels.includes(val)) {
        state.availableLabels.push(val);
        await setSetting('taskLabels', state.availableLabels);
      }
      if (!f.labels.includes(val)) f.labels.push(val);
      state.dirty = true;
      render();
    });

    wrap.querySelectorAll('[data-tf-rem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = Number(btn.dataset.tfRem);
        if (f.remindBefore.includes(m)) f.remindBefore = f.remindBefore.filter((x) => x !== m);
        else f.remindBefore.push(m);
        state.dirty = true;
        render();
      });
    });

    wrap.querySelector('[data-tf="download-ics"]')?.addEventListener('click', () => {
      const t = buildTaskFromForm();
      if (!t.title) {
        showToast(S.tasks.titleRequired);
        return;
      }
      const ics = buildTaskIcs(t);
      const safeName = t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'viec';
      triggerFileDownload(`sothu-${safeName}.ics`, ics, 'text/calendar;charset=utf-8');
      showToast(S.tasks.icsDownloaded);
    });

    wrap.querySelector('[data-tf="save"]').addEventListener('click', async () => {
      const t = buildTaskFromForm();
      if (!t.title) {
        showToast(S.tasks.titleRequired);
        wrap.querySelector('#tf-title')?.focus();
        return;
      }
      await saveTask(t);
      state.mode = 'list';
      state.dirty = false;
      syncDirty();
      showToast(S.tasks.saved);
      await loadTasks();
    });

    wrap.querySelector('[data-tf="delete"]')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: S.tasks.confirmDeleteTitle,
        message: S.tasks.confirmDeleteBody(state.editing.title),
        confirmText: S.common.delete,
        cancelText: S.common.cancel,
        danger: true,
      });
      if (!ok || destroyed) return;
      await deleteTask(state.editing.id);
      state.mode = 'list';
      state.editing = null;
      state.dirty = false;
      syncDirty();
      showToast(S.tasks.deleted);
      await loadTasks();
    });
  }

  function render() {
    if (destroyed) return;
    syncDirty();
    if (state.mode === 'form') renderForm();
    else renderList();
  }

  async function init() {
    await loadTasks();
    if (destroyed) return;
    const editId = params?.get('edit');
    if (editId) {
      const found = await getTask(editId);
      if (found && !destroyed) openForm(found);
    }
  }

  init();

  return () => {
    destroyed = true;
  };
}
