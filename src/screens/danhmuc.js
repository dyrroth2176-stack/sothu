// Màn hình Quản lý danh mục (Mốc 4: mục 4.5 đặc tả).
// Hỗ trợ 2 tab Chi tiêu | Thu nhập, kéo thả ≡ (pointer events chạy tốt trên cảm ứng),
// tạo mới / sửa (tên bắt buộc, ≥16 biểu tượng, bảng màu 5×4), xóa có kiểm tra/chuyển khoản.
import { S } from '../lib/strings.js';
import {
  addCategory,
  countTransactionsByCategory,
  deleteCategory,
  getActiveBookId,
  getCategories,
  reorderCategories,
  updateCategory,
} from '../lib/db.js';
import { CATEGORY_COLORS, PICKABLE_ICONS, renderIconSvg } from '../ui/icons.js';
import { confirmDialog, openModal } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function askReassignCategory({ name, count, candidates }) {
  return new Promise((resolve) => {
    const optionsHtml = candidates
      .map(
        (c, idx) =>
          `<option value="${c.id}" ${idx === 0 ? 'selected' : ''}>${escapeHtml(c.name)}</option>`,
      )
      .join('');

    const html = `
      <h2 class="modal__title">${escapeHtml(S.categoryMgr.reassignTitle)}</h2>
      <p class="modal__body">${escapeHtml(S.categoryMgr.reassignBody(name, count))}</p>
      <select class="dm-select" id="dm-reassign-select">${optionsHtml}</select>
      <div class="modal__actions">
        <button type="button" class="btn btn--ghost" data-action="cancel">${escapeHtml(S.common.cancel)}</button>
        <button type="button" class="btn btn--danger" data-action="confirm">${escapeHtml(S.categoryMgr.reassignConfirm)}</button>
      </div>
    `;
    const { dialog, close } = openModal({
      ariaLabel: S.categoryMgr.reassignTitle,
      content: html,
      onClose: (val) => resolve(val || null),
    });

    dialog.querySelector('[data-action="cancel"]').addEventListener('click', () => close(null));
    dialog.querySelector('[data-action="confirm"]').addEventListener('click', () => {
      const targetId = dialog.querySelector('#dm-reassign-select').value;
      close(targetId);
    });
  });
}

export function renderDanhmuc(root, params) {
  let destroyed = false;

  const returnHash = params?.get('returnHash') || '';

  const state = {
    bookId: null,
    kind: params?.get('kind') === 'in' ? 'in' : 'out',
    categories: [],
    mode: 'list', // 'list' | 'form'
    editingCat: null,
    formName: '',
    formIcon: PICKABLE_ICONS[0],
    formColor: CATEGORY_COLORS[5],
    formError: '',
    dirty: false,
  };

  root.innerHTML = `<div class="danhmuc" id="danhmuc-screen"></div>`;
  const wrap = root.querySelector('#danhmuc-screen');

  const topbarActions = document.getElementById('topbar-actions');
  let addBtn = null;
  if (topbarActions) {
    addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'topbar__action';
    addBtn.id = 'btn-add-category';
    addBtn.setAttribute('aria-label', S.categoryMgr.addBtn);
    addBtn.innerHTML = renderIconSvg('plus', 24);
    addBtn.addEventListener('click', () => openCreateForm());
    topbarActions.innerHTML = '';
    topbarActions.appendChild(addBtn);
  }

  function syncDirty() {
    if (state.mode === 'form' && state.dirty) wrap.setAttribute('data-dirty', 'true');
    else wrap.removeAttribute('data-dirty');
  }

  async function loadList() {
    state.categories = await getCategories(state.bookId, state.kind);
    if (!destroyed) render();
  }

  function openCreateForm() {
    state.mode = 'form';
    state.editingCat = null;
    state.formName = '';
    state.formIcon = PICKABLE_ICONS[0];
    state.formColor = CATEGORY_COLORS[5];
    state.formError = '';
    state.dirty = false;
    render();
    wrap.querySelector('#dm-name')?.focus();
  }

  function openEditForm(cat) {
    state.mode = 'form';
    state.editingCat = cat;
    state.formName = cat.name;
    state.formIcon = cat.icon || PICKABLE_ICONS[0];
    state.formColor = cat.color || CATEGORY_COLORS[5];
    state.formError = '';
    state.dirty = false;
    render();
  }

  function renderList() {
    const isOut = state.kind === 'out';
    if (addBtn) addBtn.hidden = false;

    wrap.innerHTML = `
      ${
        returnHash
          ? `<div class="dm-top-back">
              <button type="button" class="rep-back" data-dm="back-caller">‹ ${S.report.back}</button>
              <span class="dm-hint">${S.categoryMgr.dragHint}</span>
            </div>`
          : `<p class="dm-hint">${S.categoryMgr.dragHint}</p>`
      }
      <div class="seg" role="tablist">
        <button type="button" role="tab" class="seg__btn ${isOut ? 'seg__btn--active seg__btn--out' : ''}" aria-selected="${isOut}" data-dm-kind="out">${S.input.expense}</button>
        <button type="button" role="tab" class="seg__btn ${!isOut ? 'seg__btn--active seg__btn--in' : ''}" aria-selected="${!isOut}" data-dm-kind="in">${S.input.income}</button>
      </div>

      <div class="dm-list" id="dm-list">
        ${state.categories
          .map(
            (cat, idx) => `
            <div class="dm-row" data-cat-id="${cat.id}" data-idx="${idx}">
              <button type="button" class="dm-row__main" data-dm-edit="${cat.id}">
                <span class="tx-row__icon" style="color:${cat.color}">${renderIconSvg(cat.icon, 22)}</span>
                <span class="dm-row__name">${escapeHtml(cat.name)}</span>
              </button>
              <div class="dm-row__controls">
                <button type="button" class="dm-step" data-dm-move="up" data-cat-id="${cat.id}" aria-label="${S.categoryMgr.moveUp}" ${idx === 0 ? 'disabled' : ''}>↑</button>
                <button type="button" class="dm-step" data-dm-move="down" data-cat-id="${cat.id}" aria-label="${S.categoryMgr.moveDown}" ${idx === state.categories.length - 1 ? 'disabled' : ''}>↓</button>
                <span class="dm-handle" data-dm-handle="${cat.id}" role="button" tabindex="0" aria-label="${S.categoryMgr.dragHandle}">≡</span>
              </div>
            </div>
          `,
          )
          .join('')}
      </div>
    `;

    bindListEvents();
  }

  function bindListEvents() {
    const backCaller = wrap.querySelector('[data-dm="back-caller"]');
    if (backCaller) {
      backCaller.addEventListener('click', () => {
        location.hash = returnHash;
      });
    }

    wrap.querySelectorAll('[data-dm-kind]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextKind = btn.dataset.dmKind;
        if (nextKind === state.kind) return;
        state.kind = nextKind;
        await loadList();
      });
    });

    wrap.querySelectorAll('[data-dm-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = state.categories.find((c) => c.id === btn.dataset.dmEdit);
        if (cat) openEditForm(cat);
      });
    });

    // Nút ↑ / ↓ hỗ trợ đổi thứ tự nhanh và thân thiện kiểm thử / trợ năng
    wrap.querySelectorAll('[data-dm-move]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.catId;
        const dir = btn.dataset.dmMove === 'up' ? -1 : 1;
        const idx = state.categories.findIndex((c) => c.id === id);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= state.categories.length) return;
        const next = [...state.categories];
        const [moved] = next.splice(idx, 1);
        next.splice(target, 0, moved);
        state.categories = next;
        await reorderCategories(next.map((c) => c.id));
        render();
      });
    });

    // Kéo thả ≡ bằng Pointer Events (chạy tốt trên cảm ứng điện thoại lẫn chuột)
    const listEl = wrap.querySelector('#dm-list');
    let dragId = null;

    listEl.querySelectorAll('[data-dm-handle]').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        dragId = handle.dataset.dmHandle;
        const row = handle.closest('.dm-row');
        row.classList.add('dm-row--dragging');
        handle.setPointerCapture(e.pointerId);

        const onMove = (ev) => {
          if (!dragId) return;
          const rows = [...listEl.querySelectorAll('.dm-row')];
          const draggingRow = listEl.querySelector(`.dm-row[data-cat-id="${dragId}"]`);
          for (const other of rows) {
            if (other === draggingRow) continue;
            const rect = other.getBoundingClientRect();
            const mid = rect.top + rect.height / 2;
            if (ev.clientY < mid && draggingRow.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_PRECEDING) {
              listEl.insertBefore(draggingRow, other);
              break;
            } else if (ev.clientY > mid && draggingRow.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) {
              listEl.insertBefore(draggingRow, other.nextSibling);
              break;
            }
          }
        };

        const onUp = async () => {
          handle.removeEventListener('pointermove', onMove);
          handle.removeEventListener('pointerup', onUp);
          handle.removeEventListener('pointercancel', onUp);
          row.classList.remove('dm-row--dragging');
          if (!dragId) return;
          dragId = null;
          const newOrder = [...listEl.querySelectorAll('.dm-row')].map((el) => el.dataset.catId);
          await reorderCategories(newOrder);
          await loadList();
        };

        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onUp);
        handle.addEventListener('pointercancel', onUp);
      });
    });
  }

  function renderForm() {
    if (addBtn) addBtn.hidden = true;
    const isEdit = state.editingCat !== null;

    wrap.innerHTML = `
      <div class="rep-detail-head">
        <button type="button" class="rep-back" data-dm="cancel-form">‹ ${S.report.back}</button>
        <span class="rep-detail-head__title">${isEdit ? S.categoryMgr.editTitle : S.categoryMgr.createTitle}</span>
        <span></span>
      </div>

      <section class="form-card">
        <div class="field">
          <label class="field__label" for="dm-name">${S.categoryMgr.nameLabel}</label>
          <input
            id="dm-name"
            class="field__input"
            type="text"
            placeholder="${S.categoryMgr.namePlaceholder}"
            value="${escapeHtml(state.formName)}"
            autocomplete="off"
          />
        </div>
      </section>
      ${state.formError ? `<p class="dm-error" role="alert">${escapeHtml(state.formError)}</p>` : ''}

      <section class="dm-section">
        <h3 class="dm-section__title">${S.categoryMgr.iconLabel}</h3>
        <div class="dm-icon-grid">
          ${PICKABLE_ICONS.map((icon) => {
            const on = icon === state.formIcon;
            return `
              <button
                type="button"
                class="dm-icon-cell ${on ? 'dm-icon-cell--active' : ''}"
                data-pick-icon="${icon}"
                aria-pressed="${on}"
                aria-label="${S.categoryMgr.iconLabel} ${icon}"
                style="color:${on ? state.formColor : 'var(--text-dim)'}"
              >${renderIconSvg(icon, 24)}</button>
            `;
          }).join('')}
        </div>
      </section>

      <section class="dm-section">
        <h3 class="dm-section__title">${S.categoryMgr.colorLabel}</h3>
        <div class="dm-color-grid">
          ${CATEGORY_COLORS.map((color) => {
            const on = color.toLowerCase() === state.formColor.toLowerCase();
            return `
              <button
                type="button"
                class="dm-color-cell ${on ? 'dm-color-cell--active' : ''}"
                data-pick-color="${color}"
                aria-pressed="${on}"
                aria-label="${color}"
                style="background:${color}"
              ></button>
            `;
          }).join('')}
        </div>
      </section>

      <div class="submit-bar">
        ${
          isEdit
            ? `<button type="button" class="btn btn--danger submit-bar__delete" data-dm="delete">${S.categoryMgr.deleteBtn}</button>`
            : ''
        }
        <button type="button" class="btn btn--primary submit-bar__save" data-dm="save">${S.categoryMgr.save}</button>
      </div>
    `;

    wrap.querySelector('[data-dm="cancel-form"]').addEventListener('click', () => {
      state.mode = 'list';
      state.dirty = false;
      syncDirty();
      render();
    });

    wrap.querySelector('#dm-name').addEventListener('input', (e) => {
      state.formName = e.target.value;
      state.formError = '';
      state.dirty = true;
      syncDirty();
      const err = wrap.querySelector('.dm-error');
      if (err) err.remove();
    });

    wrap.querySelectorAll('[data-pick-icon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.formIcon = btn.dataset.pickIcon;
        state.dirty = true;
        syncDirty();
        render();
      });
    });

    wrap.querySelectorAll('[data-pick-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.formColor = btn.dataset.pickColor;
        state.dirty = true;
        syncDirty();
        render();
      });
    });

    wrap.querySelector('[data-dm="save"]').addEventListener('click', async () => {
      const clean = state.formName.trim();
      if (!clean) {
        state.formError = S.categoryMgr.nameRequired;
        render();
        wrap.querySelector('#dm-name')?.focus();
        return;
      }
      if (state.editingCat) {
        await updateCategory(state.editingCat.id, {
          name: clean,
          icon: state.formIcon,
          color: state.formColor,
        });
      } else {
        await addCategory({
          bookId: state.bookId,
          kind: state.kind,
          name: clean,
          icon: state.formIcon,
          color: state.formColor,
        });
      }
      state.mode = 'list';
      state.dirty = false;
      syncDirty();
      showToast(S.categoryMgr.saved);
      await loadList();
    });

    const delBtn = wrap.querySelector('[data-dm="delete"]');
    if (delBtn) {
      delBtn.addEventListener('click', handleDeleteCategory);
    }
  }

  async function handleDeleteCategory() {
    const cat = state.editingCat;
    if (!cat) return;
    const others = state.categories.filter((c) => c.id !== cat.id);
    if (others.length === 0) {
      showToast(S.categoryMgr.cannotDeleteLast);
      return;
    }

    const txCount = await countTransactionsByCategory(state.bookId, cat.id);
    if (txCount > 0) {
      const targetId = await askReassignCategory({
        name: cat.name,
        count: txCount,
        candidates: others,
      });
      if (!targetId || destroyed) return;
      await deleteCategory(cat.id, { bookId: state.bookId, reassignToCatId: targetId });
    } else {
      const ok = await confirmDialog({
        title: S.categoryMgr.confirmDeleteTitle,
        message: S.categoryMgr.confirmDeleteEmpty(cat.name),
        confirmText: S.common.delete,
        cancelText: S.common.cancel,
        danger: true,
      });
      if (!ok || destroyed) return;
      await deleteCategory(cat.id, { bookId: state.bookId });
    }

    state.mode = 'list';
    state.editingCat = null;
    state.dirty = false;
    syncDirty();
    showToast(S.categoryMgr.deleted);
    await loadList();
  }

  function render() {
    if (destroyed) return;
    syncDirty();
    if (state.mode === 'form') renderForm();
    else renderList();
  }

  async function init() {
    state.bookId = await getActiveBookId();
    if (destroyed) return;
    await loadList();
  }

  init();

  return () => {
    destroyed = true;
    if (topbarActions && addBtn && topbarActions.contains(addBtn)) {
      addBtn.remove();
    }
  };
}
