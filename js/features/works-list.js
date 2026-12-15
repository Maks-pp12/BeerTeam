/* ЗдайВчасно — таблиця робіт: відображення, підзаголовок, дії в рядках. */

import { $, escapeHtml, showToast } from '../core/dom.js';
import { WorkBackend, DS, WorkStats, STATUS } from '../core/globals.js';
import { state, reloadWorks } from '../core/state.js';
import { dateText, pluralDays, getWorkDeadlineInfo } from '../core/dates.js';
import * as cloud from '../cloud/index.js';
import { hasGrade } from './grades.js';
import { renderSubjectList } from './subjects.js';
import { isProfileOpen, renderProfileJournal } from './profile-view.js';
import { openModal } from './work-form.js';
import { openGradeModal } from './grade-modal.js';
import { openDeleteConfirm } from './delete-confirm.js';

function updateSubtitle() {
  if (isProfileOpen()) {
    $('.subtitle').textContent = 'Отримані бали та результати здач — в одному місці';
    return;
  }

  const formatted = new Intl.DateTimeFormat('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(`${DS.getToday()}T12:00:00`));
  const todayText = formatted.charAt(0).toUpperCase() + formatted.slice(1);

  const upcoming = state.works
    .filter(w => w.status !== STATUS.DONE)
    .map(w => DS.daysUntil(w))
    .filter(diff => diff !== null && diff >= 0)
    .sort((a, b) => a - b);

  let deadlineText = 'активних дедлайнів немає';
  if (upcoming.length > 0) {
    const nearest = upcoming[0];
    if (nearest === 0) deadlineText = 'найближчий дедлайн сьогодні';
    else if (nearest === 1) deadlineText = 'найближчий дедлайн завтра';
    else deadlineText = `найближчий дедлайн через ${pluralDays(nearest)}`;
  }

  $('.subtitle').textContent = `${todayText} · ${deadlineText}`;
}

export { updateSubtitle };

export function render() {
  renderSubjectList(); // до фільтрації: може скинути відкритий предмет, якого вже немає
  const filtered = WorkStats.applyFilters(state.works, {
    nav: state.currentNav,
    chip: state.currentChip,
    subject: state.currentSubject,
    search: $('#search').value
  });
  const sorted = DS.sortTasks(filtered, $('#sort').value);

  $('#work-list').innerHTML = sorted.map(work => {
    const info = getWorkDeadlineInfo(work);
    const isDone = work.status === STATUS.DONE;
    const isLocked = !isDone && info.className === 'status-late'; // прострочену здати не можна
    return `
    <tr class="${isDone ? 'completed' : ''}" data-id="${escapeHtml(work.id)}">
      <td>
        <button class="submit-work-btn ${isDone ? 'is-done' : ''}" type="button" data-action="toggle-done" ${isLocked ? 'disabled' : ''} title="${isDone ? 'Повернути до незданих' : isLocked ? 'Прострочену роботу вже не можна здати' : 'Позначити як здану'}">
          ${isDone ? '✓ Здано' : 'Здати'}
        </button>
      </td>
      <td><div class="work-title">${escapeHtml(work.name)}</div><div class="work-subtitle">${escapeHtml(work.subject)} · ${escapeHtml(work.type)}</div></td>
      <td><div>${dateText(work.date)}</div></td>
      <td><span class="status-pill ${info.className}">${info.label}</span></td>
      <td class="priority">${escapeHtml(work.priority)}</td>
      <td>${hasGrade(work) ? `<button class="grade-btn" type="button" data-action="grade" title="Змінити оцінку">${escapeHtml(work.score)}/${escapeHtml(work.maxScore)}</button>` : '<span>—</span>'}</td>
      <td><div class="row-actions">
        <button class="edit-btn" type="button" aria-label="Редагувати роботу" title="Редагувати">✎</button>
        <button class="delete-btn" type="button" aria-label="Видалити роботу" title="Видалити">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 4v5m4-5v5"/></svg>
        </button>
      </div></td>
    </tr>`;
  }).join('');

  $('#empty-state').hidden = sorted.length > 0;
  $('#empty-state').textContent = state.works.length === 0
    ? 'Робіт ще немає. Натисніть «Нова робота», щоб додати першу.'
    : 'Робіт не знайдено. Спробуйте змінити фільтр або пошуковий запит.';
  WorkStats.renderCounters(state.works); // верхні картки, пункти меню, лічильники предметів
  updateSubtitle();
}

// Оновлює все, що залежить від даних, на поточній сторінці.
export function refreshAll() {
  render();
  if (isProfileOpen()) renderProfileJournal();
}

// Відкат локальних даних, якщо база даних не прийняла зміну.
export function rollback(snapshot, message) {
  WorkBackend.saveTasks(snapshot);
  reloadWorks();
  refreshAll();
  showToast(message);
}

function findWorkByRow(element) {
  const row = element.closest('tr');
  return state.works.find(item => String(item.id) === String(row?.dataset.id));
}

export function initWorksList() {
  $('#work-list').addEventListener('click', async event => {
    const doneBtn = event.target.closest('[data-action="toggle-done"]');
    if (doneBtn) {
      const work = findWorkByRow(doneBtn);
      if (!work) return;
      if (work.status !== STATUS.DONE && DS.getDeadlineStatus(work) === 'overdue') {
        showToast('Прострочену роботу вже не можна здати');
        return;
      }
      const snapshot = state.works.slice();
      const updated = WorkBackend.toggleStatus(work.id);
      if (!updated) {
        showToast('Не вдалося змінити статус');
        return;
      }
      reloadWorks();
      refreshAll();
      try {
        await cloud.saveTask(updated);
        showToast(updated.status === STATUS.DONE ? 'Роботу позначено як здану' : 'Роботу повернуто до незданих');
      } catch (error) {
        rollback(snapshot, error.message || 'Не вдалося зберегти в базі даних');
      }
      return;
    }

    const gradeButton = event.target.closest('[data-action="grade"]');
    if (gradeButton) {
      const work = findWorkByRow(gradeButton);
      if (!work) return;
      if (work.status === STATUS.DONE) openGradeModal(work);
      else openModal(work);
      return;
    }

    const editButton = event.target.closest('.edit-btn');
    if (editButton) {
      const work = findWorkByRow(editButton);
      if (work) openModal(work);
      return;
    }

    const deleteButton = event.target.closest('.delete-btn');
    if (deleteButton) {
      const work = findWorkByRow(deleteButton);
      if (work) openDeleteConfirm(work);
    }
  });
}
