// Cập nhật không cần cài lại.
//
// - Service worker mới được tải ngầm và chờ (registerType 'prompt').
// - Áp dụng bản mới (kích hoạt + tải lại trang) chỉ khi an toàn:
//     * ngay lúc vừa mở app (người dùng chưa kịp nhập gì), hoặc
//     * khi app bị ẩn đi (chuyển app khác) và không có form nào đang nhập dở.
// - Sau khi tải lại, so phiên bản để hiện toast "Đã cập nhật phiên bản x.y.z".
import { registerSW } from 'virtual:pwa-register';
import { S } from './strings.js';
import { showToast } from '../ui/toast.js';

export const APP_VERSION = __APP_VERSION__;
const SEEN_KEY = 'sothu.lastSeenVersion';
const FRESH_START_MS = 4000;
const CHECK_EVERY_MS = 30 * 60 * 1000;

const startedAt = Date.now();
let updateSW = null;
let registration = null;
let pending = false;

// Màn hình nào có form đang nhập dở thì đặt data-dirty="true" lên phần tử gốc.
function userIsBusy() {
  const el = document.activeElement;
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return true;
  return !!document.querySelector('[data-dirty="true"]');
}

function applyIfSafe() {
  if (!pending || !updateSW) return;
  const fresh = Date.now() - startedAt < FRESH_START_MS;
  const hidden = document.visibilityState === 'hidden';
  if ((fresh || hidden) && !userIsBusy()) {
    pending = false;
    updateSW(true); // kích hoạt SW mới rồi tải lại trang
  }
}

export function initUpdates() {
  const last = localStorage.getItem(SEEN_KEY);
  if (last && last !== APP_VERSION) showToast(S.updatedTo(APP_VERSION));
  localStorage.setItem(SEEN_KEY, APP_VERSION);

  if (!('serviceWorker' in navigator)) return;

  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      pending = true;
      applyIfSafe();
    },
    onRegisteredSW(_url, reg) {
      registration = reg || null;
      if (!reg) return;
      setInterval(() => reg.update().catch(() => {}), CHECK_EVERY_MS);
    },
  });

  let unloading = false;
  window.addEventListener('pagehide', () => { unloading = true; });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      registration?.update().catch(() => {});
    } else {
      // Chờ 1 giây: nếu trang đang tải lại/đóng thì hẹn giờ này bị huỷ,
      // tránh kích hoạt SW mới giữa lúc trang cũ còn đang tải file.
      setTimeout(() => {
        if (!unloading && document.visibilityState === 'hidden') applyIfSafe();
      }, 1000);
    }
  });
}

export function hasPendingUpdate() {
  return pending;
}

// Cho nút "Kiểm tra cập nhật" trong Khác → Giới thiệu.
export async function checkForUpdate() {
  if (!navigator.onLine) return S.offline;
  if (!registration) return S.upToDate;
  try {
    await registration.update();
  } catch {
    return S.offline;
  }
  // onNeedRefresh chạy bất đồng bộ khi SW mới cài xong; chờ một chút.
  const waitFor = registration.installing
    ? new Promise((r) => registration.installing.addEventListener('statechange', r, { once: true }))
    : Promise.resolve();
  await Promise.race([waitFor, new Promise((r) => setTimeout(r, 3000))]);
  if (pending || registration.waiting) {
    // Người dùng chủ động bấm: áp dụng luôn nếu không bận.
    if (!userIsBusy() && updateSW) {
      updateSW(true);
      return S.checking;
    }
    return S.updateReady;
  }
  return S.upToDate;
}
