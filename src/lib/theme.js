// Quản lý chủ đề giao diện (≥ 6 theme có xem trước ngay).
export const THEMES = [
  { id: 'monotone-black', name: 'Monotone Black', bg: '#111113', surface: '#1c1c1f', accent: '#ff8c32' },
  { id: 'story-black', name: 'Story Black', bg: '#0c0d10', surface: '#171920', accent: '#f4c44e' },
  { id: 'long-night', name: 'Long night', bg: '#0c1424', surface: '#132038', accent: '#57b5ff' },
  { id: 'simple-gray', name: 'Simple Gray', bg: '#f3f4f6', surface: '#ffffff', accent: '#2c3440' },
  { id: 'blue-wind', name: 'Blue Wind', bg: '#eef5fc', surface: '#ffffff', accent: '#1c7ed6' },
  { id: 'carrot', name: 'Carrot', bg: '#181311', surface: '#251d1a', accent: '#ff7831' },
];

export function applyTheme(themeId = 'monotone-black') {
  const found = THEMES.find((t) => t.id === themeId) || THEMES[0];
  document.documentElement.setAttribute('data-theme', found.id);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', found.bg);
  return found;
}
