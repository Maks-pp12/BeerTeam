/* ЗдайВчасно — підтвердження видалення роботи. */

import { $, showToast } from '../core/dom.js';
import { WorkBackend } from '../core/globals.js';
import { state, reloadWorks } from '../core/state.js';
import * as cloud from '../cloud/index.js';
import { refreshAll, rollback } from './works-list.js';

export function openDeleteConfirm(work) {
  state.pendingDeleteId = work.id;
  $('#delete-work-name').textContent = work.name;
  $('#delete-confirm-backdrop').hidden = false;
  setTimeout(() => $('#cancel-delete').focus(), 0);
}

export function closeDeleteConfirm() {
  $('#delete-confirm-backdrop').hidden = true;
  state.pendingDeleteId = null;
}

async function deletePendingWork() {
  if (state.pendingDeleteId === null) return;
  const work = state.works.find(item => String(item.id) === String(state.pendingDeleteId));
  if (!work) {
    closeDeleteConfirm();
    return;
  }
  const snapshot = state.works.slice();
  if (!WorkBackend.deleteTask(work.id)) {
    showToast('Не вдалося видалити роботу');
    return;
  }
  reloadWorks();
  closeDeleteConfirm();
  refreshAll();
  try {
    await cloud.removeTask(work.id);
    showToast('Роботу видалено');
  } catch (error) {
    rollback(snapshot, error.message || 'Не вдалося видалити в базі даних');
  }
}

export function initDeleteConfirm() {
  $('#close-delete-confirm').addEventListener('click', closeDeleteConfirm);
  $('#cancel-delete').addEventListener('click', closeDeleteConfirm);
  $('#confirm-delete').addEventListener('click', deletePendingWork);
  $('#delete-confirm-backdrop').addEventListener('click', event => {
    if (event.target === event.currentTarget) closeDeleteConfirm();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeDeleteConfirm(); });
}
