import './styles/theme.css';
import './styles/base.css';
import './styles/nhap.css';
import './styles/lich.css';
import './styles/baocao.css';
import './styles/ngansach.css';
import './styles/danhmuc.css';
import './styles/khac.css';
import './styles/kehoach.css';
import './styles/muctieu.css';
import { S } from './lib/strings.js';
import { getAllSettings, initDB, processRecurringTransactions } from './lib/db.js';
import { getDefaultDate } from './lib/dates.js';
import { applyTheme } from './lib/theme.js';
import { initDailyReminder } from './lib/notify.js';
import { initTaskReminders } from './lib/taskReminders.js';
import { TABS, currentRoute, currentRouteParams, onRouteChange } from './router.js';
import { renderTabbar, setActiveTab } from './ui/tabbar.js';
import { showPinLock } from './ui/pinlock.js';
import { renderNhap } from './screens/nhap.js';
import { renderLich } from './screens/lich.js';
import { renderKehoach } from './screens/kehoach.js';
import { renderBaocao } from './screens/baocao.js';
import { renderNgansach } from './screens/ngansach.js';
import { renderDanhmuc } from './screens/danhmuc.js';
import { renderTimkiem } from './screens/timkiem.js';
import { renderDinhki } from './screens/dinhki.js';
import { renderMuctieu } from './screens/muctieu.js';
import { renderKhac } from './screens/khac.js';
import { initUpdates } from './lib/update.js';

const screen = document.getElementById('screen');
const title = document.getElementById('title');
const nav = document.getElementById('tabbar');

const SCREENS = {
  nhap: renderNhap,
  lich: renderLich,
  kehoach: renderKehoach,
  baocao: renderBaocao,
  ngansach: renderNgansach,
  danhmuc: renderDanhmuc,
  timkiem: renderTimkiem,
  dinhki: renderDinhki,
  muctieu: renderMuctieu,
  khac: renderKhac,
};

let activeCleanup = null;

function routeTitle(route) {
  if (route === 'khac') return S.khac;
  if (route === 'danhmuc') return S.categoryMgr.title;
  if (route === 'timkiem') return S.search.titleAll;
  if (route === 'dinhki') return S.recurring.title;
  if (route === 'muctieu') return S.goals.title;
  return S.tabs[route] || S.appName;
}

function show(route, params) {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }
  title.textContent = routeTitle(route);
  setActiveTab(nav, route);
  const cleanup = SCREENS[route](screen, params);
  if (typeof cleanup === 'function') activeCleanup = cleanup;
  screen.scrollTop = 0;
}

async function boot() {
  renderTabbar(nav);
  await initDB();
  const settings = await getAllSettings();
  applyTheme(settings.theme);

  // Tự sinh các khoản định kì đến hạn trước khi hiển thị dữ liệu
  const todayKey = getDefaultDate(new Date(), settings.dayCutoff);
  await processRecurringTransactions(todayKey);

  // Khóa PIN nếu người dùng đã bật
  if (settings.pinHash) {
    await showPinLock(settings.pinHash);
  }

  // Nếu chưa có hash trên URL, mở tab khởi động theo cài đặt
  if (!location.hash && settings.startupTab && TABS.includes(settings.startupTab)) {
    history.replaceState(null, '', `#${settings.startupTab}`);
  }

  show(currentRoute(), currentRouteParams());
  onRouteChange(show);
  initDailyReminder();
  initTaskReminders();
  initUpdates();
}

boot();
