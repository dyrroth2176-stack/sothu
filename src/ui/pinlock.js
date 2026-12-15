// Màn khóa mã PIN 4 số khi mở app (mục 4.6 đặc tả).
import { S } from '../lib/strings.js';
import { verifyPin } from '../lib/pin.js';

/**
 * Hiển thị lớp phủ khóa PIN toàn màn hình cho đến khi nhập đúng 4 số.
 */
export function showPinLock(pinHash) {
  return new Promise((resolve) => {
    let digits = '';
    let error = '';

    const overlay = document.createElement('div');
    overlay.className = 'pin-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', S.settings.pinLockTitle);

    function render() {
      const dots = Array.from({ length: 4 }, (_, i) =>
        `<span class="pin-dot ${i < digits.length ? 'pin-dot--filled' : ''}"></span>`,
      ).join('');

      overlay.innerHTML = `
        <div class="pin-box">
          <h2 class="pin-box__title">${S.settings.pinLockTitle}</h2>
          <p class="pin-box__sub">${S.settings.pinLockSubtitle}</p>
          <div class="pin-dots">${dots}</div>
          <p class="pin-error" role="alert">${error}</p>
          <div class="pin-pad">
            ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del']
              .map((k) => {
                if (k === '') return '<span class="pin-pad__spacer"></span>';
                if (k === 'del') {
                  return `<button type="button" class="pin-key pin-key--fn" data-pin-key="del" aria-label="${S.calc.del}">⌫</button>`;
                }
                return `<button type="button" class="pin-key" data-pin-key="${k}">${k}</button>`;
              })
              .join('')}
          </div>
        </div>
      `;

      overlay.querySelectorAll('[data-pin-key]').forEach((btn) => {
        btn.addEventListener('click', () => handleKey(btn.dataset.pinKey));
      });
    }

    async function handleKey(k) {
      if (k === 'del') {
        digits = digits.slice(0, -1);
        error = '';
        render();
        return;
      }
      if (digits.length >= 4) return;
      digits += k;
      error = '';
      render();
      if (digits.length === 4) {
        const ok = await verifyPin(digits, pinHash);
        if (ok) {
          document.removeEventListener('keydown', onKey);
          overlay.remove();
          resolve(true);
        } else {
          digits = '';
          error = S.settings.pinWrong;
          render();
        }
      }
    }

    function onKey(e) {
      if (/^[0-9]$/.test(e.key)) handleKey(e.key);
      else if (e.key === 'Backspace') handleKey('del');
    }

    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    render();
  });
}
