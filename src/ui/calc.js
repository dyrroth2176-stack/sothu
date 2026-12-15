// Bàn phím máy tính trượt đáy màn hình (mục 4.1: 7-8-9 ÷ AC / 4-5-6 × Del / 1-2-3 − OK / 0 00 000 +).
import { S } from '../lib/strings.js';
import {
  appendCalcKey,
  evaluateExpression,
  formatExpression,
  hasOperator,
} from '../lib/calc.js';
import { CURRENCY_SYMBOL, formatNumber } from '../lib/money.js';

/**
 * Tạo bộ điều khiển bàn phím máy tính gắn vào một container cố định.
 */
export function createCalculatorPad({ onChange, onError, onClose, sep = '.' }) {
  const el = document.createElement('section');
  el.className = 'calc-pad';
  el.setAttribute('aria-label', S.input.calcKeyboard);
  el.hidden = true;

  let expr = '';
  let open = false;

  el.innerHTML = `
    <div class="calc-pad__bar">
      <div class="calc-pad__expr-wrap">
        <span class="calc-pad__expr" data-calc-expr>0</span>
        <span class="calc-pad__preview" data-calc-preview></span>
      </div>
      <button type="button" class="calc-pad__close" data-calc-close aria-label="${S.calc.close}">✕</button>
    </div>
    <div class="calc-pad__grid">
      <button type="button" class="calc-key" data-key="7">7</button>
      <button type="button" class="calc-key" data-key="8">8</button>
      <button type="button" class="calc-key" data-key="9">9</button>
      <button type="button" class="calc-key calc-key--op" data-key="÷">÷</button>
      <button type="button" class="calc-key calc-key--fn" data-key="AC">${S.calc.ac}</button>

      <button type="button" class="calc-key" data-key="4">4</button>
      <button type="button" class="calc-key" data-key="5">5</button>
      <button type="button" class="calc-key" data-key="6">6</button>
      <button type="button" class="calc-key calc-key--op" data-key="×">×</button>
      <button type="button" class="calc-key calc-key--fn" data-key="Del">${S.calc.del}</button>

      <button type="button" class="calc-key" data-key="1">1</button>
      <button type="button" class="calc-key" data-key="2">2</button>
      <button type="button" class="calc-key" data-key="3">3</button>
      <button type="button" class="calc-key calc-key--op" data-key="−">−</button>
      <button type="button" class="calc-key calc-key--ok" data-key="OK">${S.calc.ok}</button>

      <button type="button" class="calc-key" data-key="0">0</button>
      <button type="button" class="calc-key" data-key="00">00</button>
      <button type="button" class="calc-key" data-key="000">000</button>
      <button type="button" class="calc-key calc-key--op" data-key="+">+</button>
    </div>
  `;

  const exprEl = el.querySelector('[data-calc-expr]');
  const previewEl = el.querySelector('[data-calc-preview]');
  const okBtn = el.querySelector('[data-key="OK"]');

  function syncView() {
    const formatted = formatExpression(expr, sep);
    exprEl.textContent = formatted;

    const pendingOp = hasOperator(expr);
    okBtn.textContent = pendingOp ? S.calc.eq : S.calc.ok;
    okBtn.setAttribute('aria-label', pendingOp ? S.calc.eq : S.calc.ok);

    if (pendingOp) {
      const res = evaluateExpression(expr);
      if (res.ok) {
        previewEl.textContent = `= ${formatNumber(res.value, sep)}${CURRENCY_SYMBOL}`;
      } else if (res.error === 'div0') {
        previewEl.textContent = S.input.divByZero;
      } else {
        previewEl.textContent = '';
      }
    } else {
      previewEl.textContent = '';
    }
  }

  function emitState() {
    const res = evaluateExpression(expr);
    const amount = res.ok ? Math.max(0, res.value) : 0;
    onChange?.({
      expr,
      formatted: formatExpression(expr, sep),
      amount,
      hasOp: hasOperator(expr),
      valid: res.ok,
    });
  }

  function pressKey(key) {
    if (key === 'OK') {
      if (hasOperator(expr)) {
        const res = evaluateExpression(expr);
        if (!res.ok) {
          onError?.(res.error === 'div0' ? S.input.divByZero : S.input.invalidAmount);
          return;
        }
        if (res.value < 0) {
          onError?.(S.input.invalidAmount);
          expr = '';
        } else {
          expr = res.value > 0 ? String(res.value) : '';
        }
        syncView();
        emitState();
        return;
      }
      hide();
      return;
    }

    expr = appendCalcKey(expr, key);
    syncView();
    emitState();
  }

  el.querySelectorAll('.calc-key').forEach((btn) => {
    btn.addEventListener('click', () => pressKey(btn.dataset.key));
  });

  el.querySelector('[data-calc-close]').addEventListener('click', () => hide());

  function setValue(amountOrExpr) {
    if (typeof amountOrExpr === 'number') {
      expr = amountOrExpr > 0 ? String(Math.trunc(amountOrExpr)) : '';
    } else {
      expr = String(amountOrExpr || '');
    }
    syncView();
  }

  function show() {
    if (open) return;
    open = true;
    el.hidden = false;
    syncView();
  }

  function hide() {
    if (!open) return;
    open = false;
    // Nếu đang có biểu thức dở mà người dùng đóng, tự tính nếu hợp lệ
    if (hasOperator(expr)) {
      const res = evaluateExpression(expr);
      if (res.ok && res.value >= 0) {
        expr = res.value > 0 ? String(res.value) : '';
        emitState();
      }
    }
    el.hidden = true;
    onClose?.();
  }

  function isOpen() {
    return open;
  }

  return {
    el,
    show,
    hide,
    isOpen,
    setValue,
    pressKey,
    getExpr: () => expr,
  };
}
