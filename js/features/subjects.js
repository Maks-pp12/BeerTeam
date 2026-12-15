/* ЗдайВчасно — предмети.
   Готові предмети пропонуються лише у формі. У бічній панелі показуємо тільки ті предмети,
   у яких є хоча б одна робота — тож без робіт панель порожня, а власні предмети
   з'являються там самі (так само вони потрапляють у «Бали за предметами» в профілі). */

import { $, escapeHtml, setFieldError } from '../core/dom.js';
import { state } from '../core/state.js';
import { isProfileOpen, showProfile } from './profile-view.js';
import { setActiveNav, resetChip } from './navigation.js';
import { render } from './works-list.js';

export const PRESET_SUBJECTS = ['Дискретна математика', 'Бази даних', 'Операційні системи', 'Вища математика', 'Основи програмування'];
export const CUSTOM_SUBJECT = '__custom__';
export const MAX_SUBJECT_LENGTH = 60;

const normalizeSubject = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const subjectKey = value => normalizeSubject(value).toLocaleLowerCase('uk');

// Якщо такий предмет уже є (без урахування регістру й зайвих пробілів), беремо його написання.
function resolveSubject(raw) {
  const name = normalizeSubject(raw);
  if (!name) return '';
  const known = [...PRESET_SUBJECTS, ...state.works.map(work => work.subject)].find(item => subjectKey(item) === subjectKey(name));
  return known ? normalizeSubject(known) : name;
}

// Готові + власні предмети користувача (без дублів).
function allSubjects(extra) {
  const result = [];
  const seen = new Set();
  const add = value => {
    const name = normalizeSubject(value);
    if (name && !seen.has(subjectKey(name))) { seen.add(subjectKey(name)); result.push(name); }
  };
  PRESET_SUBJECTS.forEach(add);
  state.works.map(work => work.subject).sort((a, b) => a.localeCompare(b, 'uk')).forEach(add);
  add(extra);
  return result;
}

export function fillSubjectSelect(selected) {
  const select = $('#work-subject');
  const list = allSubjects(selected);
  select.innerHTML = list.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')
    + `<option value="${CUSTOM_SUBJECT}">➕ Інший предмет…</option>`;
  const wanted = list.find(name => subjectKey(name) === subjectKey(selected)) || PRESET_SUBJECTS[0];
  select.value = wanted;
  syncSubjectFields();
}

function syncSubjectFields() {
  const custom = $('#work-subject').value === CUSTOM_SUBJECT;
  $('#work-subject-custom').hidden = !custom;
  if (!custom) {
    $('#work-subject-custom').value = '';
    setFieldError('work-subject-custom', 'subject-error', '');
  }
}

export function getSelectedSubject() {
  const select = $('#work-subject');
  return select.value === CUSTOM_SUBJECT ? resolveSubject($('#work-subject-custom').value) : resolveSubject(select.value);
}

// Бічна панель: лише предмети, що мають роботи.
export function renderSubjectList() {
  const counts = new Map();
  state.works.forEach(work => {
    const name = normalizeSubject(work.subject);
    if (name) counts.set(work.subject, (counts.get(work.subject) || 0) + 1);
  });
  const names = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'uk'));

  // відкритий предмет зник (останню роботу видалено/змінено) — повертаємось до «Усі роботи»
  if (state.currentSubject && !counts.has(state.currentSubject)) {
    state.currentSubject = null;
    state.currentNav = 'all';
    if (!isProfileOpen()) setActiveNav('all');
  }

  $('#subjects').hidden = names.length === 0;
  $('#subject-list').innerHTML = names.map(name => `
    <button class="subject ${state.currentSubject === name && !isProfileOpen() ? 'active' : ''}" type="button" data-subject="${escapeHtml(name)}">${escapeHtml(name)} <b>${counts.get(name)}</b></button>`).join('');
}

export function initSubjects() {
  $('#work-subject').addEventListener('change', () => {
    syncSubjectFields();
    if ($('#work-subject').value === CUSTOM_SUBJECT) setTimeout(() => $('#work-subject-custom').focus(), 0);
  });
  $('#work-subject-custom').addEventListener('input', () => setFieldError('work-subject-custom', 'subject-error', ''));

  $('#subject-list').addEventListener('click', event => {
    const button = event.target.closest('.subject');
    if (!button) return;
    setActiveNav(null);
    button.classList.add('active');
    showProfile(false);
    state.currentNav = 'all';
    state.currentSubject = button.dataset.subject;
    $('#search').value = '';
    resetChip('all');
    render();
  });
}
