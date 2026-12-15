import './styles/theme.css';
import './styles/base.css';
import { S } from './lib/strings.js';
import { currentRoute, onRouteChange } from './router.js';
import { renderTabbar, setActiveTab } from './ui/tabbar.js';
import { renderKhac } from './screens/khac.js';
import { initUpdates } from './lib/update.js';

const screen = document.getElementById('screen');
const title = document.getElementById('title');
const nav = document.getElementById('tabbar');

function placeholder(root) {
  root.innerHTML = `<p class="empty">${S.comingSoon}</p>`;
}

const SCREENS = {
  nhap: placeholder,
  lich: placeholder,
  kehoach: placeholder,
  baocao: placeholder,
  ngansach: placeholder,
  khac: renderKhac,
};

function show(route) {
  title.textContent = route === 'khac' ? S.khac : S.tabs[route];
  setActiveTab(nav, route);
  SCREENS[route](screen);
  screen.scrollTop = 0;
}

renderTabbar(nav);
show(currentRoute());
onRouteChange(show);
initUpdates();
