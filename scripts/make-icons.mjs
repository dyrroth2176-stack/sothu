// Tạo icon PNG cho PWA mà không cần thư viện ngoài.
// Chạy: node scripts/make-icons.mjs  (chỉ cần chạy lại khi muốn đổi icon)
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const BG = [17, 17, 19];
const ACCENT = [255, 140, 50];
const WHITE = [255, 255, 255];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const SS = 4; // khử răng cưa 4x4
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const [pr, pg, pb, pa] = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
        r += pr * pa; g += pg * pa; b += pb * pa; a += pa;
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = a ? Math.round(r / a) : 0;
      raw[o + 1] = a ? Math.round(g / a) : 0;
      raw[o + 2] = a ? Math.round(b / a) : 0;
      raw[o + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundRect(u, v, x0, y0, x1, y1, r) {
  const cx = Math.min(Math.max(u, x0 + r), x1 - r);
  const cy = Math.min(Math.max(v, y0 + r), y1 - r);
  return (u - cx) ** 2 + (v - cy) ** 2 <= r * r;
}

// Hình vẽ trong hệ toạ độ 0..1; `pad` thu nhỏ phần hình (cho icon maskable).
function art(pad, rounded) {
  return (u, v) => {
    if (rounded && !inRoundRect(u, v, 0, 0, 1, 1, 0.22)) return [0, 0, 0, 0];
    const s = 1 - pad * 2;
    const x = (u - pad) / s, y = (v - pad) / s;
    // Đồng xu cam
    const d = Math.hypot(x - 0.5, y - 0.5);
    if (d <= 0.36) {
      // 3 dòng sổ màu trắng
      const lines = [[0.36, 0.64], [0.36, 0.64], [0.36, 0.54]];
      const ys = [0.4, 0.5, 0.6];
      for (let i = 0; i < 3; i++) {
        if (inRoundRect(x, y, lines[i][0], ys[i] - 0.025, lines[i][1], ys[i] + 0.025, 0.025)) return [...WHITE, 1];
      }
      return [...ACCENT, 1];
    }
    return [...BG, 1];
  };
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', png(192, art(0.06, true)));
writeFileSync('public/icons/icon-512.png', png(512, art(0.06, true)));
writeFileSync('public/icons/icon-maskable-512.png', png(512, art(0.16, false)));
writeFileSync('public/icons/apple-touch-icon.png', png(180, art(0.1, false)));
writeFileSync('public/icons/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#111113"/><circle cx="50" cy="50" r="32" fill="#ff8c32"/><g fill="#fff"><rect x="34" y="37" width="25" height="4.5" rx="2.2"/><rect x="34" y="46" width="25" height="4.5" rx="2.2"/><rect x="34" y="55" width="16" height="4.5" rx="2.2"/></g></svg>`);
console.log('Đã tạo icon trong public/icons');
