// Băm mã PIN 4 số bằng SHA-256 (Web Crypto API, chạy thuần trên thiết bị).
export async function hashPin(pin) {
  const clean = String(pin || '').trim();
  const data = new TextEncoder().encode(`sothu-pin:${clean}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyPin(pin, storedHash) {
  if (!storedHash) return true;
  const h = await hashPin(pin);
  return h === storedHash;
}

export function isValidPinFormat(pin) {
  return /^\d{4}$/.test(String(pin || '').trim());
}
