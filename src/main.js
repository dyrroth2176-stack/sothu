import './styles/theme.css';
import './styles/base.css';
import './styles/nhap.css';
import './styles/lich.css';
import { S } from './lib/strings.js';
import { initDB } from './lib/db.js';
import { currentRoute, currentRouteParams, onRouteChange } from './router.js';
import { renderTabbar, setActiveTab } from './ui/tabbar.js';
import { renderNhap } from './screens/nhap.js';
import { renderLich } from './screens/lich.js';
import { renderKhac } from './screens/khac.js';
import { initUpdates } from './lib/update.js';

const screen = document.getElementById('screen');
const title = document.getElementById('title');
const nav = document.getElementById('tabbar');

function placeholder(root) {
  root.innerHTML = `<p class="empty">${S.comingSoon}</p>`;
}

const SCREENS = {
  nhap: renderNhap,
  lich: renderLich,
  kehoach: placeholder,
  baocao: placeholder,
  ngansach: placeholder,
  khac: renderKhac,
};

let activeCleanup = null;

function show(route, params) {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }
  title.textContent = route === 'khac' ? S.khac : S.tabs[route];
  setActiveTab(nav, route);
  const cleanup = SCREENS[route](screen, params);
  if (typeof cleanup === 'function') activeCleanup = cleanup;
  screen.scrollTop = 0;
}

async function boot() {
  renderTabbar(nav);
  await initDB();
  show(currentRoute(), currentRouteParams());
  onRouteChange(show);
  initUpdates();
}

boot();
