// Logic xử lý công việc, lặp lại từng lần (doneDates), parser thêm nhanh & nhắc việc (Mốc 6: mục 5.1).
import { addDays, daysInMonth, isValidDateKey, parseDateKey, shiftMonth, toDateKey } from './dates.js';
import { clampMonthDay } from './recurrence.js';

export const DEFAULT_TASK_LABELS = ['gym', 'học', 'nộp báo cáo', 'ứng tuyển', 'khác'];

/**
 * Kiểm tra việc đã hoàn thành cho ngày dateKey chưa (hoàn thành từng lần qua doneDates).
 */
export function isTaskDoneOn(task, dateKey) {
  return Array.isArray(task?.doneDates) && task.doneDates.includes(dateKey);
}

/**
 * Sinh các ngày xuất hiện (YYYY-MM-DD) của 1 task trong khoảng [startDate, endDate].
 */
export function getTaskOccurrencesInRange(task, startDate, endDate) {
  if (!task || !isValidDateKey(task.date) || !isValidDateKey(startDate) || !isValidDateKey(endDate)) {
    return [];
  }
  if (endDate < startDate) return [];

  const repeat = task.repeat;
  const freq = repeat?.freq || 'none';
  if (!repeat || freq === 'none') {
    return task.date >= startDate && task.date <= endDate ? [task.date] : [];
  }

  const until = repeat.until && isValidDateKey(repeat.until) && repeat.until < endDate
    ? repeat.until
    : endDate;
  if (until < task.date || until < startDate) return [];

  const interval = Math.max(1, Math.trunc(Number(repeat.interval) || 1));
  const out = [];

  if (freq === 'daily' || freq === 'every_n_days') {
    const step = freq === 'daily' ? interval : interval;
    const baseDt = parseDateKey(task.date);
    let cur = task.date;
    if (cur < startDate) {
      const sDt = parseDateKey(startDate);
      const diffDays = Math.floor((sDt - baseDt) / 86400000);
      const jumps = Math.ceil(diffDays / step);
      cur = addDays(task.date, Math.max(0, jumps) * step);
    }
    for (let guard = 0; guard < 1000 && cur <= until; guard++) {
      if (cur >= startDate) out.push(cur);
      cur = addDays(cur, step);
    }
    return out;
  }

  if (freq === 'weekly') {
    const startDt = parseDateKey(task.date);
    const weekdays = Array.isArray(repeat.weekdays) && repeat.weekdays.length > 0
      ? new Set(repeat.weekdays.map((w) => ((Number(w) % 7) + 7) % 7))
      : new Set([startDt.getDay()]);

    const anchorWeekStart = new Date(
      startDt.getFullYear(),
      startDt.getMonth(),
      startDt.getDate() - startDt.getDay(),
      12,
      0,
      0,
      0,
    );

    let cur = startDate > task.date ? startDate : task.date;
    for (let guard = 0; guard < 1500 && cur <= until; guard++) {
      const curDt = parseDateKey(cur);
      const diffDays = Math.round((curDt - anchorWeekStart) / 86400000);
      const weekIdx = Math.floor(diffDays / 7);
      if (weekIdx >= 0 && weekIdx % interval === 0 && weekdays.has(curDt.getDay())) {
        out.push(cur);
      }
      cur = addDays(cur, 1);
    }
    return out;
  }

  if (freq === 'monthly') {
    const startDt = parseDateKey(task.date);
    const targetDay = startDt.getDate();
    let y = startDt.getFullYear();
    let m = startDt.getMonth() + 1;
    for (let guard = 0; guard < 600; guard++) {
      const candidate = clampMonthDay(y, m, targetDay);
      if (candidate > until) break;
      if (candidate >= task.date && candidate >= startDate) {
        out.push(candidate);
      }
      const next = shiftMonth(y, m, interval);
      y = next.year;
      m = next.month;
    }
    return out;
  }

  return [];
}

/**
 * Lấy danh sách các lần chưa xong bị quá hạn (trước todayKey).
 */
export function getOverdueInstances(tasks, todayKey, lookbackDays = 30) {
  if (!isValidDateKey(todayKey)) return [];
  const yesterday = addDays(todayKey, -1);
  const lookbackStart = addDays(todayKey, -lookbackDays);
  const list = [];

  for (const task of tasks) {
    const freq = task.repeat?.freq || 'none';
    if (freq === 'none') {
      if (task.date < todayKey && !isTaskDoneOn(task, task.date)) {
        list.push({ task, date: task.date, overdue: true });
      }
    } else {
      const occs = getTaskOccurrencesInRange(task, lookbackStart, yesterday);
      for (const d of occs) {
        if (!isTaskDoneOn(task, d)) {
          list.push({ task, date: d, overdue: true });
        }
      }
    }
  }

  list.sort((a, b) => (a.date === b.date ? (a.task.time || '').localeCompare(b.task.time || '') : a.date < b.date ? -1 : 1));
  return list;
}

/**
 * Parser thêm nhanh tiếng Việt đơn giản:
 * - "gym 18h" -> { title: "gym", date: today, time: "18:00", allDay: false, labels: ["gym"] }
 * - "nộp báo cáo ngày mai 9h" -> { title: "nộp báo cáo", date: tomorrow, time: "09:00", allDay: false, labels: ["nộp báo cáo"] }
 * - "học tiếng anh 20/12 14h30" -> { title: "học tiếng anh", date: "YYYY-12-20", time: "14:30", allDay: false, labels: ["học"] }
 */
export function parseQuickTask(input, todayKey) {
  let text = String(input || '').trim();
  if (!text) return null;

  let date = todayKey;
  let time = '';
  let allDay = true;

  // 1. Từ khóa ngày tương đối
  if (/\bngày\s*kia\b/i.test(text)) {
    date = addDays(todayKey, 2);
    text = text.replace(/\bngày\s*kia\b/i, ' ');
  } else if (/\bngày\s*mai\b/i.test(text)) {
    date = addDays(todayKey, 1);
    text = text.replace(/\bngày\s*mai\b/i, ' ');
  } else if (/\bhôm\s*nay\b/i.test(text)) {
    date = todayKey;
    text = text.replace(/\bhôm\s*nay\b/i, ' ');
  }

  // 2. Ngày dạng dd/mm hoặc dd/mm/yyyy
  const dmMatch = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(text);
  if (dmMatch) {
    const d = Number(dmMatch[1]);
    const m = Number(dmMatch[2]);
    const baseDt = parseDateKey(todayKey);
    const y = dmMatch[3] ? Number(dmMatch[3]) : baseDt.getFullYear();
    const maxD = daysInMonth(y, m);
    if (m >= 1 && m <= 12 && d >= 1 && d <= maxD) {
      date = toDateKey(new Date(y, m - 1, d, 12, 0, 0, 0));
      text = text.replace(dmMatch[0], ' ');
    }
  }

  // 3. Giờ dạng "18h", "9h30", "14:30", "8g15"
  const timeMatch = /\b(\d{1,2})\s*(?:[hg:]\s*(\d{1,2})?)\b/i.exec(text);
  if (timeMatch && (/[hg:]/i.test(timeMatch[0]))) {
    const h = Number(timeMatch[1]);
    const min = timeMatch[2] !== undefined && timeMatch[2] !== '' ? Number(timeMatch[2]) : 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      time = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      allDay = false;
      text = text.replace(timeMatch[0], ' ');
    }
  }

  // Dọn khoảng trắng thừa và từ "lúc" ở cuối
  const title = text.replace(/\blúc\s*$/i, '').replace(/\s+/g, ' ').trim();
  if (!title) return null;

  // Tự gắn nhãn khớp từ khóa mặc định
  const lower = title.toLowerCase();
  const labels = [];
  for (const lb of ['gym', 'nộp báo cáo', 'ứng tuyển', 'học']) {
    if (lower.includes(lb)) labels.push(lb);
  }

  return {
    title,
    date,
    time,
    allDay,
    labels,
  };
}

/**
 * Tìm các mốc nhắc việc đã đến giờ hoặc bị bỏ lỡ trong ngày hôm nay.
 */
export function evaluateTaskReminders(tasks, now = new Date(), notifiedKeys = new Set()) {
  const todayKey = toDateKey(now);
  const tomorrowKey = addDays(todayKey, 1);
  const nowMs = now.getTime();
  const dueNow = [];
  const missed = [];

  for (const task of tasks) {
    if (!Array.isArray(task.remindBefore) || task.remindBefore.length === 0) continue;
    const occs = getTaskOccurrencesInRange(task, todayKey, tomorrowKey);
    for (const dateKey of occs) {
      if (isTaskDoneOn(task, dateKey)) continue;
      const dt = parseDateKey(dateKey);
      const [h, m] = !task.allDay && task.time ? task.time.split(':').map(Number) : [8, 0];
      const eventMs = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), h || 0, m || 0, 0, 0).getTime();

      for (const mins of task.remindBefore) {
        const triggerMs = eventMs - Number(mins) * 60000;
        const triggerDay = toDateKey(new Date(triggerMs));
        if (triggerDay !== todayKey) continue;
        if (triggerMs > nowMs) continue;

        const key = `${task.id}:${dateKey}:${mins}`;
        if (notifiedKeys.has(key)) continue;

        const entry = { key, task, dateKey, mins, eventMs, triggerMs };
        if (nowMs - triggerMs <= 2 * 60 * 1000) {
          dueNow.push(entry);
        } else {
          missed.push(entry);
        }
      }
    }
  }

  return { dueNow, missed };
}
