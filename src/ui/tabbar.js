import { TABS } from '../router.js';
import { S } from '../lib/strings.js';

// Icon nét đơn giản, tô theo currentColor.
const ICONS = {
  nhap: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  lich: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  kehoach: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.5l2.7 2.7L16 9.8"/>',
  baocao: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15 3.8A8.5 8.5 0 0 1 20.2 9H15z"/>',
  ngansach: '<rect x="3.5" y="6" width="17" height="13" rx="2"/><path d="M3.5 10h17M15 14.5h2.5"/>',
};

export function renderTabbar(nav) {
  nav.innerHTML = TABS.map(
    (t) => `<a class="tab" href="#${t}" data-tab="${t}">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[t]}</svg>
      <span>${S.tabs[t]}</span>
    </a>`,
  ).join('');
}

export function setActiveTab(nav, route) {
  nav.querySelectorAll('.tab').forEach((a) => {
    const on = a.dataset.tab === route;
    a.classList.toggle('tab--active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}
