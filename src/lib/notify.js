// Nhắc ghi chép hàng ngày khi app đang mở (dùng registration.showNotification cho Android Chrome).
import { getAllSettings, setSetting } from './db.js';
import { toDateKey } from './dates.js';
import { S } from './strings.js';
import { showToast } from '../ui/toast.js';

let timerId = null;

export async function sendAppNotification(title, body) {
  if ('serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
          badge: `${import.meta.env.BASE_URL}icons/icon-192.png`,
          tag: 'sothu-daily-reminder',
        });
        return true;
      }
    } catch {
      // Dự phòng nếu chưa có SW
    }
  }
  showToast(`${title}: ${body}`, 4500);
  return false;
}

export async function checkDailyReminder(now = new Date()) {
  const settings = await getAllSettings();
  if (!settings.dailyReminderEnabled) return false;
  const timeStr = settings.dailyReminderTime || '21:00';
  const [h, m] = timeStr.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return false;

  const today = toDateKey(now);
  if (settings.dailyReminderLastSent === today) return false;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const targetMin = h * 60 + m;
  if (nowMin >= targetMin) {
    await setSetting('dailyReminderLastSent', today);
    await sendAppNotification(S.appName, S.settings.reminderNotificationBody);
    return true;
  }
  return false;
}

export function initDailyReminder() {
  if (timerId) clearInterval(timerId);
  checkDailyReminder().catch(() => {});
  timerId = setInterval(() => checkDailyReminder().catch(() => {}), 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkDailyReminder().catch(() => {});
    }
  });
}
