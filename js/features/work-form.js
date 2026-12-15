/* ЗдайВчасно — модальне вікно «Нова робота / Редагувати роботу». */

import { $, $$, setFieldError, showToast } from '../core/dom.js';
import { WorkBackend, DS, STATUS } from '../core/globals.js';
import { state, reloadWorks } from '../core/state.js';
import * as cloud from '../cloud/index.js';
import { validateGrade } from './grades.js';
import { PRESET_SUBJECTS, MAX_SUBJECT_LENGTH, fillSubjectSelect, getSelectedSubject } from './subjects.js';
import { refreshAll, rollback } from './works-list.js';

function chooseSegment(container, attribute, value) {
  $$(`[${attribute}]`, $(container)).forEach(button => button.classList.toggle('chosen', button.getAttribute(attribute) === value));
}

// Бали можна вносити лише для зданої роботи (статус «Виконано»).
function syncGradeFields() {
  const done = state.selectedStatus === STATUS.DONE;
  $('#score').disabled = !done;
  $('#max-score').disabled = !done;
  $('#grade-helper').textContent = done
    ? 'Вкажіть отримані та максимальні бали або залиште порожніми — внесете пізніше.'
    : 'Поля балів стануть доступні, коли статус роботи буде «Виконано».';
  if (!done) {
    $('#score-error').textContent = '';
    $('#max-score-error').textContent = '';
  }
}

export function openModal(work = null) {
  $('#modal-title').textContent = work ? 'Редагувати роботу' : 'Нова робота';
  $('#work-id').value = work?.id || '';
  $('#work-name').value = work?.name || '';
  fillSubjectSelect(work?.subject || PRESET_SUBJECTS[0]);
  $('#work-date').value = work?.date || DS.getToday();
  $('#work-time').value = work?.time || '23:59';
  $('#score').value = work?.score ?? '';
  $('#max-score').value = work?.maxScore ?? '';
  $('#score-error').textContent = '';
  $('#max-score-error').textContent = '';
  setFieldError('work-name', 'name-error', '');
  setFieldError('work-date', 'date-error', '');
  $('#notes').value = work?.notes || '';
  state.selectedType = work?.type || 'Лабораторна';
  state.selectedPriority = work?.priority || 'Середній';
  state.selectedStatus = work?.status === STATUS.DONE ? STATUS.DONE : STATUS.IN_PROGRESS;
  chooseSegment('#type-options', 'data-type', state.selectedType);
  chooseSegment('#priority-options', 'data-priority', state.selectedPriority);
  chooseSegment('#status-options', 'data-status', state.selectedStatus);
  syncGradeFields();
  $('#modal-backdrop').hidden = false;
  setTimeout(() => $('#work-name').focus(), 0);
}

export function closeModal() {
  $('#modal-backdrop').hidden = true;
}

async function submitWorkForm(event) {
  event.preventDefault();

  const id = $('#work-id').value;
  setFieldError('work-name', 'name-error', '');
  setFieldError('work-date', 'date-error', '');

  const subject = getSelectedSubject();
  if (!subject) {
    setFieldError('work-subject-custom', 'subject-error', 'Вкажіть назву предмета');
    showToast('Вкажіть назву предмета');
    $('#work-subject-custom').focus();
    return;
  }
  if (subject.length > MAX_SUBJECT_LENGTH) {
    setFieldError('work-subject-custom', 'subject-error', `Назва предмета — не довше ${MAX_SUBJECT_LENGTH} символів`);
    showToast('Назва предмета занадто довга');
    return;
  }

  const isDone = state.selectedStatus === STATUS.DONE;
  const gradeError = isDone ? validateGrade($('#score').value, $('#max-score').value) : null;
  $('#score-error').textContent = gradeError?.scoreError || '';
  $('#max-score-error').textContent = gradeError?.maxScoreError || '';
  if (gradeError) {
    showToast(gradeError.message);
    return;
  }

  const snapshot = state.works.slice();
  const result = WorkBackend.submitTask({
    id: id || undefined,
    name: $('#work-name').value,
    subject,
    type: state.selectedType,
    date: $('#work-date').value,
    time: $('#work-time').value || '23:59',
    status: state.selectedStatus,
    priority: state.selectedPriority,
    // для незданої роботи поля балів не змінюємо (збережені бали, якщо були, лишаються)
    score: isDone ? $('#score').value : undefined,
    maxScore: isDone ? $('#max-score').value : undefined,
    notes: $('#notes').value
  });

  if (!result.ok) {
    const { field, message } = result.error;
    if (field === 'name') setFieldError('work-name', 'name-error', message);
    else if (field === 'date') setFieldError('work-date', 'date-error', message);
    showToast(message);
    return;
  }

  reloadWorks();
  closeModal();
  refreshAll();
  try {
    await cloud.saveTask(result.task);
    showToast(id ? 'Роботу оновлено' : 'Роботу додано');
  } catch (error) {
    rollback(snapshot, error.message || 'Не вдалося зберегти в базі даних');
  }
}

export function initWorkForm() {
  $('#close-modal').addEventListener('click', closeModal);
  $('#cancel-modal').addEventListener('click', closeModal);
  $('#modal-backdrop').addEventListener('click', event => { if (event.target === event.currentTarget) closeModal(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });

  $$('[data-type]').forEach(button => button.addEventListener('click', () => {
    state.selectedType = button.dataset.type;
    chooseSegment('#type-options', 'data-type', state.selectedType);
  }));
  $$('[data-priority]').forEach(button => button.addEventListener('click', () => {
    state.selectedPriority = button.dataset.priority;
    chooseSegment('#priority-options', 'data-priority', state.selectedPriority);
  }));
  $$('[data-status]').forEach(button => button.addEventListener('click', () => {
    state.selectedStatus = button.dataset.status;
    chooseSegment('#status-options', 'data-status', state.selectedStatus);
    syncGradeFields();
  }));

  // Помилка зникає одразу, щойно користувач починає її виправляти.
  [['#score', '#score-error'], ['#max-score', '#max-score-error'], ['#work-name', '#name-error'], ['#work-date', '#date-error']].forEach(([input, error]) => {
    $(input).addEventListener('input', () => {
      $(error).textContent = '';
      $(input).classList.remove('invalid');
    });
  });

  $('#work-form').addEventListener('submit', submitWorkForm);
}
