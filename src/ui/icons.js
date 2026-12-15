// Bộ biểu tượng SVG nhẹ, dùng stroke/fill theo currentColor.
export const CATEGORY_ICONS = {
  // Chi tiêu (11 mặc định)
  food: '<path d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M16 3v18M16 3c2.5 0 4 2.5 4 6s-1.5 5-4 5"/>',
  cart: '<circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/><path d="M3 4h2.5l2.2 10.5a1.5 1.5 0 0 0 1.5 1.2h8.3a1.5 1.5 0 0 0 1.4-1.1L20.5 8H6.3"/>',
  shirt: '<path d="M8.5 4L5 6.5 3 10l3 1.5L7.5 9.5V20h9V9.5l1.5 2L21 10l-2-3.5L15.5 4a3.5 3.5 0 0 1-7 0z"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M18.5 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="16.5" cy="9" r="2.5"/><path d="M15.5 14a4.5 4.5 0 0 1 5 5"/>',
  heartPulse: '<path d="M12 20s-7.5-4.8-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.2 12 20 12 20z"/><path d="M8 12h2l1.2-2.5 1.8 4.5 1.2-2h1.8"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5z"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>',
  bolt: '<path d="M13 2L4.5 13.5H11l-1 8.5L19.5 10.5H13l0-8.5z"/>',
  motorbike: '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M6 17l3-6h5l2 3h2M13 7h3l2 4M9 11l-1.5-2.5"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2"/><circle cx="12" cy="18" r="1"/>',
  home: '<path d="M3.5 10.5L12 3.5l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-5.5h5V20"/>',

  // Thu nhập (6 mặc định)
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 12.5h18"/>',
  gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v7.5h14v-7.5M12 8.5V20"/><path d="M12 8.5H8.5a2 2 0 1 1 0-4C10.8 4.5 12 8.5 12 8.5zM12 8.5h3.5a2 2 0 1 0 0-4C13.2 4.5 12 8.5 12 8.5z"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/><path d="M12 14v5M8.5 20h7"/>',
  coins: '<ellipse cx="10" cy="7.5" rx="6" ry="2.5"/><path d="M4 7.5v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-5"/><path d="M10 15c3.3 0 6-1.1 6-2.5v4c0 1.4-2.7 2.5-6 2.5s-6-1.1-6-2.5v-4"/>',
  trendUp: '<path d="M3.5 17.5l5.5-5.5 4 4 7.5-8.5"/><path d="M15 7.5h5.5V13"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M15.5 12.5h5.5v3h-5.5a1.5 1.5 0 0 1 0-3z"/><path d="M6 6l10-2.5L17.5 6"/>',

  // Tiện ích & dự phòng
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7h7M8.5 11.5h1M12 11.5h1M15.5 11.5h0M8.5 15h1M12 15h1M15.5 15h0M8.5 18h4.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  tag: '<path d="M4 12V4h8l8 8-8 8-8-8z"/><circle cx="8.5" cy="8.5" r="1.2"/>',
};

export function renderIconSvg(name, size = 22) {
  const path = CATEGORY_ICONS[name] || CATEGORY_ICONS.tag;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}
