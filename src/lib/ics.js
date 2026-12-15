// Xuất file .ics (iCalendar RFC 5545) và link mẫu Google Calendar cho công việc (Mốc 6: mục 5.1).
import { addDays, parseDateKey } from './dates.js';

const TZID = 'Asia/Ho_Chi_Minh';
const ICS_WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function escapeIcsText(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\\n')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Tạo chuỗi RRULE chuẩn RFC 5545 từ đối tượng repeat của task.
 * Ví dụ: gym mỗi 2 ngày -> "FREQ=DAILY;INTERVAL=2".
 */
export function buildRRuleValue(repeat) {
  if (!repeat || !repeat.freq || repeat.freq === 'none') return '';
  const interval = Math.max(1, Math.trunc(Number(repeat.interval) || 1));
  const parts = [];

  if (repeat.freq === 'daily' || repeat.freq === 'every_n_days') {
    parts.push('FREQ=DAILY');
    if (interval > 1 || repeat.freq === 'every_n_days') parts.push(`INTERVAL=${interval}`);
  } else if (repeat.freq === 'weekly') {
    parts.push('FREQ=WEEKLY');
    if (interval > 1) parts.push(`INTERVAL=${interval}`);
    if (Array.isArray(repeat.weekdays) && repeat.weekdays.length > 0) {
      const byDay = [...new Set(repeat.weekdays)]
        .map((w) => ICS_WEEKDAYS[((Number(w) % 7) + 7) % 7])
        .join(',');
      parts.push(`BYDAY=${byDay}`);
    }
  } else if (repeat.freq === 'monthly') {
    parts.push('FREQ=MONTHLY');
    if (interval > 1) parts.push(`INTERVAL=${interval}`);
  } else {
    return '';
  }

  if (repeat.until && /^\d{4}-\d{2}-\d{2}$/.test(repeat.until)) {
    parts.push(`UNTIL=${repeat.until.replace(/-/g, '')}T235959Z`);
  }

  return parts.join(';');
}

/**
 * Chuyển số phút nhắc trước thành chuẩn ISO 8601 duration cho VALARM TRIGGER.
 * 0 -> "-PT0M", 30 -> "-PT30M", 60 -> "-PT1H", 1440 -> "-P1D".
 */
export function formatAlarmTrigger(minutes) {
  const mins = Math.max(0, Math.trunc(Number(minutes) || 0));
  if (mins === 0) return '-PT0M';
  if (mins % 1440 === 0) return `-P${mins / 1440}D`;
  if (mins % 60 === 0) return `-PT${mins / 60}H`;
  return `-PT${mins}M`;
}

function formatIcsLocalDateTime(dateKey, timeStr, addMinutes = 0) {
  const dt = parseDateKey(dateKey);
  const [h, m] = (timeStr || '09:00').split(':').map(Number);
  const d = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), h || 0, (m || 0) + addMinutes, 0, 0);
  return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;
}

function formatUtcStamp(date = new Date()) {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

/**
 * Tạo nội dung file .ics hoàn chỉnh (CRLF, TZID=Asia/Ho_Chi_Minh, RRULE, VALARM, escape ký tự).
 */
export function buildTaskIcs(task, now = new Date()) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SoThu//PWA//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    `TZID:${TZID}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:+07',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${task.id || 'sothu-task'}@sothu.local`,
    `DTSTAMP:${formatUtcStamp(now)}`,
    `SUMMARY:${escapeIcsText(task.title)}`,
  ];

  if (task.notes) {
    lines.push(`DESCRIPTION:${escapeIcsText(task.notes)}`);
  }

  if (task.allDay || !task.time) {
    const startCompact = task.date.replace(/-/g, '');
    const endCompact = addDays(task.date, 1).replace(/-/g, '');
    lines.push(`DTSTART;VALUE=DATE:${startCompact}`);
    lines.push(`DTEND;VALUE=DATE:${endCompact}`);
  } else {
    const dur = Math.max(15, Math.trunc(Number(task.durationMin) || 60));
    lines.push(`DTSTART;TZID=${TZID}:${formatIcsLocalDateTime(task.date, task.time, 0)}`);
    lines.push(`DTEND;TZID=${TZID}:${formatIcsLocalDateTime(task.date, task.time, dur)}`);
  }

  const rrule = buildRRuleValue(task.repeat);
  if (rrule) {
    lines.push(`RRULE:${rrule}`);
  }

  if (Array.isArray(task.remindBefore)) {
    for (const mins of task.remindBefore) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(task.title)}`,
        `TRIGGER:${formatAlarmTrigger(mins)}`,
        'END:VALARM',
      );
    }
  }

  lines.push('END:VEVENT', 'END:VCALENDAR', '');
  return lines.join('\r\n');
}

/**
 * Tạo liên kết mở mẫu Google Calendar trên trình duyệt/điện thoại (có hỗ trợ recur).
 */
export function buildGoogleCalendarUrl(task) {
  const params = new URLSearchParams();
  params.set('action', 'TEMPLATE');
  params.set('text', task.title || '');
  if (task.notes) params.set('details', task.notes);
  params.set('ctz', TZID);

  if (task.allDay || !task.time) {
    const startCompact = task.date.replace(/-/g, '');
    const endCompact = addDays(task.date, 1).replace(/-/g, '');
    params.set('dates', `${startCompact}/${endCompact}`);
  } else {
    const dur = Math.max(15, Math.trunc(Number(task.durationMin) || 60));
    const s = formatIcsLocalDateTime(task.date, task.time, 0);
    const e = formatIcsLocalDateTime(task.date, task.time, dur);
    params.set('dates', `${s}/${e}`);
  }

  const rrule = buildRRuleValue(task.repeat);
  if (rrule) params.set('recur', `RRULE:${rrule}`);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
