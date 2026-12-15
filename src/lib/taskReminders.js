// Bộ hẹn giờ nhắc việc khi app đang mở (kiểm tra mỗi 30 giây và khi tab hiện lại).
// Banner trên cùng + rung (navigator.vibrate) + âm báo Web Audio + registration.showNotification.
import { listTasks } from './db.js';
import { evaluateTaskReminders } from './tasks.js';
import { sendAppNotification } from './notify.js';
import { S } from './strings.js';

const STORAGE_KEY = 'sothu.notifiedReminders';
let intervalId = null;

function loadNotifiedSet() {
  try {
    const arr = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveNotifiedSet(set) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...set].slice(-200)));
  } catch {
    // bỏ qua
  }
}

function playBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    setTimeout(() => ctx.close().catch(() => {}), 350);
  } catch {
    // Trình duyệt có thể chặn autoplay trước khi người dùng chạm
  }
}

function showReminderBanner(title, lines) {
  let banner = document.getElementById('reminder-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'reminder-banner';
    banner.className = 'rem-banner';
    banner.setAttribute('role', 'alert');
    const app = document.getElementById('app');
    if (app) app.prepend(banner);
    else document.body.prepend(banner);
  }

  banner.innerHTML = `
    <div class="rem-banner__body">
      <strong class="rem-banner__title">${title}</strong>
      <div class="rem-banner__list">${lines.map((l) => `<div>${l}</div>`).join('')}</div>
    </div>
    <button type="button" class="rem-banner__close" aria-label="${S.common.ok}">✕</button>
  `;
  banner.querySelector('.rem-banner__close').addEventListener('click', () => banner.remove());
}

export async function checkTaskReminders({ showMissed = false } = {}) {
  const tasks = await listTasks();
  if (tasks.length === 0) return;

  const notified = loadNotifiedSet();
  const { dueNow, missed } = evaluateTaskReminders(tasks, new Date(), notified);

  if (dueNow.length > 0) {
    for (const item of dueNow) notified.add(item.key);
    saveNotifiedSet(notified);

    const lines = dueNow.map((i) => `${i.task.time ? `${i.task.time} · ` : ''}${i.task.title}`);
    showReminderBanner(S.tasks.reminderBannerTitle, lines);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([160, 80, 160]);
    }
    playBeep();
    await sendAppNotification(S.tasks.reminderBannerTitle, lines.join('; '));
  } else if (showMissed && missed.length > 0) {
    for (const item of missed) notified.add(item.key);
    saveNotifiedSet(notified);

    const lines = missed.map((i) => `${i.task.time ? `${i.task.time} · ` : ''}${i.task.title}`);
    showReminderBanner(S.tasks.missedBannerTitle, lines);
  }
}

export function initTaskReminders() {
  if (intervalId) clearInterval(intervalId);
  checkTaskReminders({ showMissed: true }).catch(() => {});
  intervalId = setInterval(() => checkTaskReminders({ showMissed: false }).catch(() => {}), 30 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkTaskReminders({ showMissed: false }).catch(() => {});
    }
  });
}
