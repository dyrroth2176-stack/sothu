// Điều hướng bằng hash: #nhap, #lich, #kehoach, #baocao, #ngansach, #khac
export const TABS = ['nhap', 'lich', 'kehoach', 'baocao', 'ngansach'];
export const ROUTES = [...TABS, 'khac'];
export const DEFAULT_ROUTE = 'nhap';

export function currentRoute() {
  const r = location.hash.replace(/^#/, '');
  return ROUTES.includes(r) ? r : DEFAULT_ROUTE;
}

export function onRouteChange(fn) {
  window.addEventListener('hashchange', () => fn(currentRoute()));
}
