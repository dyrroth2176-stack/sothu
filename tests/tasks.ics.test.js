import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach } from 'vitest';
import {
  evaluateTaskReminders,
  getOverdueInstances,
  getTaskOccurrencesInRange,
  isTaskDoneOn,
  parseQuickTask,
} from '../src/lib/tasks.js';
import { buildGoogleCalendarUrl, buildTaskIcs, escapeIcsText } from '../src/lib/ics.js';
import { closeDB, deleteTask, listTasks, saveTask, toggleTaskDoneDate } from '../src/lib/db.js';

afterEach(async () => {
  await closeDB();
});

describe('tasks.js & ics.js (Mốc 6)', () => {
  it('parser thêm nhanh tiếng Việt hiểu "gym 18h", "nộp báo cáo ngày mai 9h", dd/mm', () => {
    expect(parseQuickTask('gym 18h', '2026-12-15')).toEqual({
      title: 'gym',
      date: '2026-12-15',
      time: '18:00',
      allDay: false,
      labels: ['gym'],
    });
    expect(parseQuickTask('nộp báo cáo ngày mai 9h', '2026-12-15')).toEqual({
      title: 'nộp báo cáo',
      date: '2026-12-16',
      time: '09:00',
      allDay: false,
      labels: ['nộp báo cáo'],
    });
    expect(parseQuickTask('học toán 20/12 14h30', '2026-12-15')).toEqual({
      title: 'học toán',
      date: '2026-12-20',
      time: '14:30',
      allDay: false,
      labels: ['học'],
    });
  });

  it('xuất .ics chuẩn RFC 5545 cho "gym" mỗi 2 ngày lúc 18:00 nhắc trước 30 phút', () => {
    const task = {
      id: 'gym-1',
      title: 'gym, tập ngực; vai',
      notes: 'Dòng 1\nDòng 2',
      date: '2026-12-15',
      time: '18:00',
      durationMin: 60,
      allDay: false,
      repeat: { freq: 'every_n_days', interval: 2 },
      remindBefore: [30],
    };
    const ics = buildTaskIcs(task, new Date('2026-12-15T10:00:00Z'));

    // Kiểm tra CRLF, TZID Asia/Ho_Chi_Minh, RRULE, VALARM TRIGGER:-PT30M và escape ký tự
    expect(ics).toContain('\r\n');
    expect(ics).toContain('TZID=Asia/Ho_Chi_Minh:20261215T180000');
    expect(ics).toContain('RRULE:FREQ=DAILY;INTERVAL=2');
    expect(ics).toContain('BEGIN:VALARM\r\nACTION:DISPLAY');
    expect(ics).toContain('TRIGGER:-PT30M');
    expect(ics).toContain('SUMMARY:gym\\, tập ngực\\; vai');
    expect(ics).toContain('DESCRIPTION:Dòng 1\\nDòng 2');
    expect(escapeIcsText('a;b,c\\d')).toBe('a\\;b\\,c\\\\d');

    const gcal = buildGoogleCalendarUrl(task);
    expect(gcal).toContain('https://calendar.google.com/calendar/render?');
    expect(gcal).toContain('recur=RRULE%3AFREQ%3DDAILY%3BINTERVAL%3D2');
    expect(gcal).toContain('ctz=Asia%2FHo_Chi_Minh');
  });

  it('lặp lại mỗi 2 ngày và hoàn thành từng lần qua doneDates', async () => {
    const saved = await saveTask({
      title: 'gym',
      date: '2026-12-15',
      time: '18:00',
      allDay: false,
      repeat: { freq: 'every_n_days', interval: 2 },
      remindBefore: [30],
    });

    const occs = getTaskOccurrencesInRange(saved, '2026-12-15', '2026-12-20');
    expect(occs).toEqual(['2026-12-15', '2026-12-17', '2026-12-19']);

    // Hoàn thành ngày 15 không đánh dấu ngày 17
    const afterToggle = await toggleTaskDoneDate(saved.id, '2026-12-15');
    expect(isTaskDoneOn(afterToggle, '2026-12-15')).toBe(true);
    expect(isTaskDoneOn(afterToggle, '2026-12-17')).toBe(false);

    // Quá hạn ngày 17 khi hôm nay là ngày 18
    const overdue = getOverdueInstances([afterToggle], '2026-12-18');
    expect(overdue.map((i) => i.date)).toEqual(['2026-12-17']);

    // Nhắc việc: 17:30 ngày 17 (trước 30 phút so với 18:00)
    const { dueNow } = evaluateTaskReminders([afterToggle], new Date(2026, 11, 17, 17, 30, 30), new Set());
    expect(dueNow).toHaveLength(1);
    expect(dueNow[0].task.title).toBe('gym');

    await deleteTask(saved.id);
    const remaining = await listTasks();
    expect(remaining.some((t) => t.id === saved.id)).toBe(false);
  });
});
