// Điều hướng bằng hash: #nhap, #lich, #kehoach, #baocao, #ngansach, #khac
// Hỗ trợ thêm tham số sau dấu ? (vd: #nhap?edit=<id>).
export const TABS = ['nhap', 'lich', 'kehoach', 'baocao', 'ngansach'];
export const ROUTES = [...TABS, 'khac', 'danhmuc', 'timkiem', 'dinhki', 'muctieu'];
export const DEFAULT_ROUTE = 'nhap';

function splitHash() {
  const raw = location.hash.replace(/^#/, '');
  const qIdx = raw.indexOf('?');
  if (qIdx === -1) return { path: raw, search: '' };
  return { path: raw.slice(0, qIdx), search: raw.slice(qIdx + 1) };
}

export function currentRoute() {
  const { path } = splitHash();
  return ROUTES.includes(path) ? path : DEFAULT_ROUTE;
}

export function currentRouteParams() {
  const { search } = splitHash();
  return new URLSearchParams(search);
}

export function navigate(route, params) {
  const target = ROUTES.includes(route) ? route : DEFAULT_ROUTE;
  const qs = params ? new URLSearchParams(params).toString() : '';
  const nextHash = qs ? `#${target}?${qs}` : `#${target}`;
  if (location.hash === nextHash) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = nextHash;
  }
}

export function onRouteChange(fn) {
  window.addEventListener('hashchange', () => fn(currentRoute(), currentRouteParams()));
}
