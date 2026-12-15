// Hộp thoại modal và xác nhận dùng chung (theo theme tối).
import { S } from '../lib/strings.js';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Mở hộp thoại modal tuỳ biến, trả về hàm close().
 */
export function openModal({ ariaLabel, content, onClose }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  if (ariaLabel) backdrop.setAttribute('aria-label', ariaLabel);

  const dialog = document.createElement('div');
  dialog.className = 'modal-dialog';
  if (typeof content === 'string') {
    dialog.innerHTML = content;
  } else if (content instanceof Node) {
    dialog.appendChild(content);
  }
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);

  let closed = false;
  function close(result) {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
    if (onClose) onClose(result);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close(null);
    }
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close(null);
  });
  document.addEventListener('keydown', onKeyDown);

  return { backdrop, dialog, close };
}

/**
 * Hộp thoại xác nhận (dùng cho mọi thao tác xóa).
 * Trả về Promise<boolean>.
 */
export function confirmDialog({
  title,
  message,
  confirmText = S.common.delete,
  cancelText = S.common.cancel,
  danger = true,
}) {
  return new Promise((resolve) => {
    const html = `
      <h2 class="modal__title">${escapeHtml(title)}</h2>
      <p class="modal__body">${escapeHtml(message)}</p>
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-action="cancel">${escapeHtml(cancelText)}</button>
        <button type="button" class="btn ${danger ? 'btn--danger' : 'btn--primary'}" data-action="confirm">${escapeHtml(confirmText)}</button>
      </div>
    `;
    const { dialog, close } = openModal({
      ariaLabel: title,
      content: html,
      onClose: (val) => resolve(Boolean(val)),
    });

    dialog.querySelector('[data-action="cancel"]').addEventListener('click', () => close(false));
    dialog.querySelector('[data-action="confirm"]').addEventListener('click', () => close(true));
    dialog.querySelector('[data-action="cancel"]').focus();
  });
}
