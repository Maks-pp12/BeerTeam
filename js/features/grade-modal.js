/* ЗдайВчасно — модальне вікно «Внести бали» для зданої роботи. */

import { $, showToast } from '../core/dom.js';
import { WorkBackend, STATUS } from '../core/globals.js';
import { state, reloadWorks } from '../core/state.js';
import * as cloud from '../cloud/index.js';
import { validateGrade } from './grades.js';
import { refreshAll, rollback } from './works-list.js';

export function openGradeModal(work) {
  $('#grade-work-id').value = work.id;
  $('#grade-work-context').textContent = `${work.name} · ${work.subject}`;
  $('#grade-score').value = work.score ?? '';
  $('#grade-max-score').value = work.maxScore ?? '';
  $('#grade-score-error').textContent = '';
  $('#grade-max-score-error').textContent = '';
  $('#grade-modal-backdrop').hidden = false;
  setTimeout(() => $('#grade-score').focus(), 0);
}

export function closeGradeModal() {
  $('#grade-modal-backdrop').hidden = true;
}

async function submitGradeForm(event) {
  event.preventDefault();
  const score = $('#grade-score').value.trim();
  const maxScore = $('#grade-max-score').value.trim();
  const validation = validateGrade(score, maxScore);
  $('#grade-score-error').textContent = validation?.scoreError || '';
  $('#grade-max-score-error').textContent = validation?.maxScoreError || '';
  if (validation) {
    showToast(validation.message);
    return;
  }

  const workId = $('#grade-work-id').value;
  const work = state.works.find(item => String(item.id) === String(workId) && item.status === STATUS.DONE);
  if (!work) {
    closeGradeModal();
    showToast('Здану роботу не знайдено');
    return;
  }

  const snapshot = state.works.slice();
  const result = WorkBackend.submitTask({ id: work.id, score, maxScore });
  if (!result.ok) {
    showToast(result.error.message || 'Не вдалося зберегти бали');
    return;
  }

  reloadWorks();
  closeGradeModal();
  refreshAll();
  try {
    await cloud.saveTask(result.task);
    showToast('Бали збережено');
  } catch (error) {
    rollback(snapshot, error.message || 'Не вдалося зберегти в базі даних');
  }
}

export function initGradeModal() {
  $('#close-grade-modal').addEventListener('click', closeGradeModal);
  $('#cancel-grade').addEventListener('click', closeGradeModal);
  $('#grade-modal-backdrop').addEventListener('click', event => {
    if (event.target === event.currentTarget) closeGradeModal();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeGradeModal(); });

  // Помилка зникає одразу, щойно користувач починає її виправляти.
  [['#grade-score', '#grade-score-error'], ['#grade-max-score', '#grade-max-score-error']].forEach(([input, error]) => {
    $(input).addEventListener('input', () => {
      $(error).textContent = '';
      $(input).classList.remove('invalid');
    });
  });

  $('#grade-form').addEventListener('submit', submitGradeForm);
}
