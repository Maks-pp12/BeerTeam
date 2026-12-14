/* ЗдайВчасно — інтерфейс.
   Дані, дати, сортування та лічильники — у backend.js (WorkBackend, DeadlineSorting, WorkStats).
   backend.js підключається звичайним <script> ПЕРЕД цим модулем. */

import * as cloud from './cloud.js';

const { WorkBackend, DeadlineSorting: DS, WorkStats } = window;
if (!WorkBackend || !DS || !WorkStats) {
  throw new Error('backend.js не завантажено: перевірте підключення у index.html');
}
const { STATUS } = WorkBackend;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// Старі локальні дані (до переходу на базу даних) очищаються один раз.
const LEGACY_STORAGE_KEYS = ['zday-vchasno-tasks', 'zday-vchasno-profile', 'workTrackerWorksV3', 'workTrackerWorksV2', 'workTrackerWorks', 'tasks'];
const DATA_VERSION_KEY = 'zday-data-version';
const DATA_VERSION = '2';

function wipeLegacyStorage() {
  try {
    if (localStorage.getItem(DATA_VERSION_KEY) === DATA_VERSION) return;
    LEGACY_STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
    localStorage.setItem(DATA_VERSION_KEY, DATA_VERSION);
  } catch (error) { /* сховище недоступне — не критично */ }
}

// localStorage — лише кеш поточного користувача; джерело правди — база даних.
function clearLocalCache() {
  try { localStorage.removeItem(WorkBackend.STORAGE_KEY); } catch (error) { /* ігноруємо */ }
}

let currentProfile = null;

function normalizeTelegram(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

/* ---------- Оцінки ---------- */

function hasGrade(work) {
  return work.score !== null && work.score !== undefined && work.score !== '' &&
    work.maxScore !== null && work.maxScore !== undefined && work.maxScore !== '';
}

function validateGrade(score, maxScore) {
  const scoreEmpty = String(score ?? '').trim() === '';
  const maxScoreEmpty = String(maxScore ?? '').trim() === '';
  if (scoreEmpty && maxScoreEmpty) return null;
  const scoreValue = scoreEmpty ? null : Number(score);
  const maxScoreValue = maxScoreEmpty ? null : Number(maxScore);
  if (!scoreEmpty && (!Number.isFinite(scoreValue) || scoreValue < 0)) {
    return { message: 'Отримана кількість балів не може бути від’ємною.', scoreError: 'Введіть невід’ємне число.', maxScoreError: '' };
  }
  if (!maxScoreEmpty && (!Number.isFinite(maxScoreValue) || maxScoreValue < 0)) {
    return { message: 'Максимальна кількість балів не може бути від’ємною.', scoreError: '', maxScoreError: 'Введіть невід’ємне число.' };
  }
  if (!maxScoreEmpty && maxScoreValue === 0) {
    return {
      message: 'Максимальна кількість балів має бути більшою за нуль.',
      scoreError: scoreEmpty ? 'Вкажіть отримані бали.' : '',
      maxScoreError: 'Максимум балів має бути більшим за нуль.'
    };
  }
  if (scoreEmpty || maxScoreEmpty) {
    return {
      message: 'Заповніть обидва поля оцінки.',
      scoreError: scoreEmpty ? 'Вкажіть отримані бали.' : '',
      maxScoreError: maxScoreEmpty ? 'Вкажіть максимальну кількість балів.' : ''
    };
  }
  if (scoreValue > maxScoreValue) {
    return { message: 'Отримані бали не можуть перевищувати максимальні.', scoreError: 'Отримані бали більші за максимум.', maxScoreError: '' };
  }
  return null;
}

/* ---------- Форма профілю ---------- */

function validateProfile(editing = false) {
  const firstName = $('#profile-first-name').value.trim();
  const lastName = $('#profile-last-name').value.trim();
  const telegram = $('#profile-telegram').value.trim();
  const pin = $('#profile-pin').value;
  let valid = true;

  const inputs = {
    'first-name-error': '#profile-first-name',
    'last-name-error': '#profile-last-name',
    'telegram-error': '#profile-telegram',
    'pin-error': '#profile-pin'
  };
  const setError = (errorId, message) => {
    const input = $(inputs[errorId]);
    $(`#${errorId}`).textContent = message;
    input.classList.toggle('invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (message) valid = false;
  };

  setError('first-name-error', firstName ? '' : 'Введіть ім’я');
  setError('last-name-error', lastName ? '' : 'Введіть прізвище');

  if (editing) {
    setError('telegram-error', '');
    setError('pin-error', '');
  } else {
    const telegramValue = telegram.replace(/^@/, '');
    const telegramValid = /^[A-Za-z0-9][A-Za-z0-9_]{4,31}$/.test(telegramValue);
    setError('telegram-error', telegramValid ? '' : 'Введіть Telegram username у форматі @username (5–32 символи)');
    setError('pin-error', pin.length >= 6 ? '' : 'PIN має містити щонайменше 6 символів');
  }
  $('#register-error').textContent = '';

  return valid ? { firstName, lastName, telegram: normalizeTelegram(telegram), pin } : null;
}

function openProfileForm(editing = false) {
  $('#login-screen').hidden = true;
  $('#registration-title').textContent = editing ? 'Редагувати особисті дані' : 'Реєстрація профілю';
  $('.registration-lead').textContent = editing
    ? 'Оновіть ім’я або прізвище. Telegram username змінити не можна: він потрібен для входу.'
    : 'Створіть акаунт: Telegram username і PIN потрібні, щоб бачити свої дедлайни з будь-якого пристрою.';
  $('#save-profile').textContent = editing ? 'Зберегти зміни' : 'Створити профіль';
  $('#cancel-profile-edit').hidden = !editing;
  $('#pin-field').hidden = editing;
  $('#go-login-row').hidden = editing;
  $('#profile-telegram').readOnly = editing;
  $('#profile-first-name').value = editing ? currentProfile?.firstName || '' : '';
  $('#profile-last-name').value = editing ? currentProfile?.lastName || '' : '';
  $('#profile-telegram').value = editing ? currentProfile?.telegram || '' : '';
  $('#profile-pin').value = '';
  ['first-name-error', 'last-name-error', 'telegram-error', 'pin-error', 'register-error'].forEach(id => {
    $(`#${id}`).textContent = '';
  });
  $$('#profile-form input').forEach(input => {
    input.classList.remove('invalid');
    input.setAttribute('aria-invalid', 'false');
  });
  $('#profile-registration').hidden = false;
  setTimeout(() => $('#profile-first-name').focus(), 0);
}

function showLogin() {
  $('#profile-registration').hidden = true;
  $('#login-telegram').value = '';
  $('#login-pin').value = '';
  $('#login-error').textContent = '';
  $('#login-screen').hidden = false;
  setTimeout(() => $('#login-telegram').focus(), 0);
}

function closeProfileForm() {
  $('#profile-registration').hidden = true;
}

/* ---------- Дати ---------- */

const dateText = (value) => {
  if (DS.toDayNumber(value) === null) return '—';
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short' }).format(date).replace('.', '');
};

function pluralDays(days) {
  const mod10 = days % 10;
  const mod100 = days % 100;
  if (mod10 === 1 && mod100 !== 11) return `${days} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${days} дні`;
  return `${days} днів`;
}

function getWorkDeadlineInfo(work) {
  const status = DS.getDeadlineStatus(work);
  const days = DS.daysUntil(work);
  if (status === 'done') return { className: 'status-done', label: 'Здано' };
  if (status === 'nodate') return { className: 'status-future', label: 'Без дати' };
  if (status === 'overdue') return { className: 'status-late', label: `Прострочено на ${pluralDays(Math.abs(days))}` };
  if (days === 0) return { className: 'status-soon', label: 'Сьогодні' };
  if (days === 1) return { className: 'status-soon', label: 'Завтра' };
  if (days === 2) return { className: 'status-soon', label: 'Післязавтра' };
  return { className: 'status-future', label: `Через ${pluralDays(days)}` };
}

/* ---------- Дані ---------- */

let works = [];
const reloadWorks = () => { works = WorkBackend.loadTasks(); };

let currentNav = 'all';
let currentChip = 'all';
let currentSubject = null;
let selectedType = 'Лабораторна';
let selectedPriority = 'Середній';
let selectedStatus = STATUS.IN_PROGRESS;
let pendingDeleteId = null;

/* ---------- Відображення ---------- */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

/* ---------- Предмети ----------
   Готові предмети пропонуються лише у формі. У бічній панелі показуємо тільки ті предмети,
   у яких є хоча б одна робота — тож без робіт панель порожня, а власні предмети
   з'являються там самі (так само вони потрапляють у «Бали за предметами» в профілі). */
const PRESET_SUBJECTS = ['Дискретна математика', 'Бази даних', 'Операційні системи', 'Вища математика', 'Основи програмування'];
const CUSTOM_SUBJECT = '__custom__';
const MAX_SUBJECT_LENGTH = 60;

const normalizeSubject = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const subjectKey = value => normalizeSubject(value).toLocaleLowerCase('uk');

// Якщо такий предмет уже є (без урахування регістру й зайвих пробілів), беремо його написання.
function resolveSubject(raw) {
  const name = normalizeSubject(raw);
  if (!name) return '';
  const known = [...PRESET_SUBJECTS, ...works.map(work => work.subject)].find(item => subjectKey(item) === subjectKey(name));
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
  works.map(work => work.subject).sort((a, b) => a.localeCompare(b, 'uk')).forEach(add);
  add(extra);
  return result;
}

function fillSubjectSelect(selected) {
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

function getSelectedSubject() {
  const select = $('#work-subject');
  return select.value === CUSTOM_SUBJECT ? resolveSubject($('#work-subject-custom').value) : resolveSubject(select.value);
}

$('#work-subject').addEventListener('change', () => {
  syncSubjectFields();
  if ($('#work-subject').value === CUSTOM_SUBJECT) setTimeout(() => $('#work-subject-custom').focus(), 0);
});
$('#work-subject-custom').addEventListener('input', () => setFieldError('work-subject-custom', 'subject-error', ''));

// Бічна панель: лише предмети, що мають роботи.
function renderSubjectList() {
  const counts = new Map();
  works.forEach(work => {
    const name = normalizeSubject(work.subject);
    if (name) counts.set(work.subject, (counts.get(work.subject) || 0) + 1);
  });
  const names = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'uk'));

  // відкритий предмет зник (останню роботу видалено/змінено) — повертаємось до «Усі роботи»
  if (currentSubject && !counts.has(currentSubject)) {
    currentSubject = null;
    currentNav = 'all';
    if (!isProfileOpen()) setActiveNav('all');
  }

  $('#subjects').hidden = names.length === 0;
  $('#subject-list').innerHTML = names.map(name => `
    <button class="subject ${currentSubject === name && !isProfileOpen() ? 'active' : ''}" type="button" data-subject="${escapeHtml(name)}">${escapeHtml(name)} <b>${counts.get(name)}</b></button>`).join('');
}

$('#subject-list').addEventListener('click', event => {
  const button = event.target.closest('.subject');
  if (!button) return;
  setActiveNav(null);
  button.classList.add('active');
  showProfile(false);
  currentNav = 'all';
  currentSubject = button.dataset.subject;
  $('#search').value = '';
  resetChip('all');
  render();
});

function isProfileOpen() {
  return !profileView.hidden;
}

function updateSubtitle() {
  if (isProfileOpen()) {
    $('.subtitle').textContent = 'Отримані бали та результати здач — в одному місці';
    return;
  }

  const formatted = new Intl.DateTimeFormat('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date(`${DS.getToday()}T12:00:00`));
  const todayText = formatted.charAt(0).toUpperCase() + formatted.slice(1);

  const upcoming = works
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

function render() {
  renderSubjectList(); // до фільтрації: може скинути відкритий предмет, якого вже немає
  const filtered = WorkStats.applyFilters(works, {
    nav: currentNav,
    chip: currentChip,
    subject: currentSubject,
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
  $('#empty-state').textContent = works.length === 0
    ? 'Робіт ще немає. Натисніть «Нова робота», щоб додати першу.'
    : 'Робіт не знайдено. Спробуйте змінити фільтр або пошуковий запит.';
  WorkStats.renderCounters(works); // верхні картки, пункти меню, лічильники предметів
  updateSubtitle();
}

function chooseSegment(container, attribute, value) {
  $$(`[${attribute}]`, $(container)).forEach(button => button.classList.toggle('chosen', button.getAttribute(attribute) === value));
}

/* ---------- Модальні вікна ---------- */

function setFieldError(inputId, errorId, message) {
  $(`#${errorId}`).textContent = message || '';
  $(`#${inputId}`).classList.toggle('invalid', Boolean(message));
}

// Повтор нагадувань має сенс лише тоді, коли обрано, коли нагадати вперше.
function syncReminderFields() {
  const enabled = $('#reminder').value !== '';
  $('#reminder-repeat').disabled = !enabled;
  if (!enabled) $('#reminder-repeat').value = '';
}

$('#reminder').addEventListener('change', syncReminderFields);

// Бали можна вносити лише для зданої роботи (статус «Виконано»).
function syncGradeFields() {
  const done = selectedStatus === STATUS.DONE;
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

function openModal(work = null) {
  $('#modal-title').textContent = work ? 'Редагувати роботу' : 'Нова робота';
  $('#work-id').value = work?.id || '';
  $('#work-name').value = work?.name || '';
  fillSubjectSelect(work?.subject || PRESET_SUBJECTS[0]);
  $('#work-date').value = work?.date || DS.getToday();
  $('#work-time').value = work?.time || '23:59';
  $('#reminder').value = work ? String(work.remind ?? '') : '1440';
  $('#reminder-repeat').value = work ? String(work.remindEvery ?? '') : '';
  syncReminderFields();
  $('#score').value = work?.score ?? '';
  $('#max-score').value = work?.maxScore ?? '';
  $('#score-error').textContent = '';
  $('#max-score-error').textContent = '';
  setFieldError('work-name', 'name-error', '');
  setFieldError('work-date', 'date-error', '');
  $('#notes').value = work?.notes || '';
  selectedType = work?.type || 'Лабораторна';
  selectedPriority = work?.priority || 'Середній';
  selectedStatus = work?.status === STATUS.DONE ? STATUS.DONE : STATUS.IN_PROGRESS;
  chooseSegment('#type-options', 'data-type', selectedType);
  chooseSegment('#priority-options', 'data-priority', selectedPriority);
  chooseSegment('#status-options', 'data-status', selectedStatus);
  syncGradeFields();
  $('#modal-backdrop').hidden = false;
  setTimeout(() => $('#work-name').focus(), 0);
}

function closeModal() {
  $('#modal-backdrop').hidden = true;
}

function openDeleteConfirm(work) {
  pendingDeleteId = work.id;
  $('#delete-work-name').textContent = work.name;
  $('#delete-confirm-backdrop').hidden = false;
  setTimeout(() => $('#cancel-delete').focus(), 0);
}

function closeDeleteConfirm() {
  $('#delete-confirm-backdrop').hidden = true;
  pendingDeleteId = null;
}

function openGradeModal(work) {
  $('#grade-work-id').value = work.id;
  $('#grade-work-context').textContent = `${work.name} · ${work.subject}`;
  $('#grade-score').value = work.score ?? '';
  $('#grade-max-score').value = work.maxScore ?? '';
  $('#grade-score-error').textContent = '';
  $('#grade-max-score-error').textContent = '';
  $('#grade-modal-backdrop').hidden = false;
  setTimeout(() => $('#grade-score').focus(), 0);
}

function closeGradeModal() {
  $('#grade-modal-backdrop').hidden = true;
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// Поки йде запис у базу, не перезавантажуємо дані з Realtime (щоб не затерти локальну зміну).
let pendingWrites = 0;
async function syncWrite(operation) {
  pendingWrites++;
  try { return await operation(); } finally { pendingWrites--; }
}

// Відкат локальних даних, якщо база даних не прийняла зміну.
function rollback(snapshot, message) {
  WorkBackend.saveTasks(snapshot);
  reloadWorks();
  refreshAll();
  showToast(message);
}

async function deletePendingWork() {
  if (pendingDeleteId === null) return;
  const work = works.find(item => String(item.id) === String(pendingDeleteId));
  if (!work) {
    closeDeleteConfirm();
    return;
  }
  const snapshot = works.slice();
  if (!WorkBackend.deleteTask(work.id)) {
    showToast('Не вдалося видалити роботу');
    return;
  }
  reloadWorks();
  closeDeleteConfirm();
  refreshAll();
  try {
    await syncWrite(() => cloud.removeTask(work.id));
    showToast('Роботу видалено');
  } catch (error) {
    rollback(snapshot, error.message || 'Не вдалося видалити в базі даних');
  }
}

/* ---------- Події: загальні ---------- */

$('#search').addEventListener('input', render);
$('#sort').addEventListener('change', render);
$('#add-work').addEventListener('click', () => {
  if (isProfileOpen()) {
    showProfile(false);
    setActiveNav('all');
    render();
  } else openModal();
});
$('#close-modal').addEventListener('click', closeModal);
$('#cancel-modal').addEventListener('click', closeModal);
$('#modal-backdrop').addEventListener('click', event => { if (event.target === event.currentTarget) closeModal(); });
$('#close-delete-confirm').addEventListener('click', closeDeleteConfirm);
$('#cancel-delete').addEventListener('click', closeDeleteConfirm);
$('#confirm-delete').addEventListener('click', deletePendingWork);
$('#delete-confirm-backdrop').addEventListener('click', event => {
  if (event.target === event.currentTarget) closeDeleteConfirm();
});
$('#close-grade-modal').addEventListener('click', closeGradeModal);
$('#cancel-grade').addEventListener('click', closeGradeModal);
$('#grade-modal-backdrop').addEventListener('click', event => {
  if (event.target === event.currentTarget) closeGradeModal();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeModal();
    closeDeleteConfirm();
    closeGradeModal();
  }
});

$$('[data-filter]').forEach(button => button.addEventListener('click', () => {
  $$('.filter-chip').forEach(item => item.classList.remove('selected'));
  button.classList.add('selected');
  currentChip = button.dataset.filter;
  render();
}));

$$('[data-type]').forEach(button => button.addEventListener('click', () => {
  selectedType = button.dataset.type;
  chooseSegment('#type-options', 'data-type', selectedType);
}));
$$('[data-priority]').forEach(button => button.addEventListener('click', () => {
  selectedPriority = button.dataset.priority;
  chooseSegment('#priority-options', 'data-priority', selectedPriority);
}));
$$('[data-status]').forEach(button => button.addEventListener('click', () => {
  selectedStatus = button.dataset.status;
  chooseSegment('#status-options', 'data-status', selectedStatus);
  syncGradeFields();
}));

// Помилка зникає одразу, щойно користувач починає її виправляти.
[['#score', '#score-error'], ['#max-score', '#max-score-error'], ['#grade-score', '#grade-score-error'], ['#grade-max-score', '#grade-max-score-error'],
 ['#work-name', '#name-error'], ['#work-date', '#date-error']].forEach(([input, error]) => {
  $(input).addEventListener('input', () => {
    $(error).textContent = '';
    $(input).classList.remove('invalid');
  });
});

/* ---------- Форма роботи ---------- */

$('#work-form').addEventListener('submit', async event => {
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

  const isDone = selectedStatus === STATUS.DONE;
  const gradeError = isDone ? validateGrade($('#score').value, $('#max-score').value) : null;
  $('#score-error').textContent = gradeError?.scoreError || '';
  $('#max-score-error').textContent = gradeError?.maxScoreError || '';
  if (gradeError) {
    showToast(gradeError.message);
    return;
  }

  const snapshot = works.slice();
  const result = WorkBackend.submitTask({
    id: id || undefined,
    name: $('#work-name').value,
    subject,
    type: selectedType,
    date: $('#work-date').value,
    time: $('#work-time').value || '23:59',
    remind: $('#reminder').value,
    remindEvery: $('#reminder-repeat').value,
    status: selectedStatus,
    priority: selectedPriority,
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
    await syncWrite(() => cloud.saveTask(result.task));
    showToast(id ? 'Роботу оновлено' : 'Роботу додано');
  } catch (error) {
    rollback(snapshot, error.message || 'Не вдалося зберегти в базі даних');
  }
});

/* ---------- Таблиця робіт ---------- */

function findWorkByRow(element) {
  const row = element.closest('tr');
  return works.find(item => String(item.id) === String(row?.dataset.id));
}

$('#work-list').addEventListener('click', async event => {
  const doneBtn = event.target.closest('[data-action="toggle-done"]');
  if (doneBtn) {
    const work = findWorkByRow(doneBtn);
    if (!work) return;
    if (work.status !== STATUS.DONE && DS.getDeadlineStatus(work) === 'overdue') {
      showToast('Прострочену роботу вже не можна здати');
      return;
    }
    const snapshot = works.slice();
    const updated = WorkBackend.toggleStatus(work.id);
    if (!updated) {
      showToast('Не вдалося змінити статус');
      return;
    }
    reloadWorks();
    refreshAll();
    try {
      await syncWrite(() => cloud.saveTask(updated));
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

/* ---------- Сторінка профілю ---------- */

const profileView = document.createElement('section');
profileView.id = 'profile-view';
profileView.hidden = true;
profileView.className = 'profile-view';
profileView.innerHTML = `
<section class="profile-summary">
  <div class="profile-person">
    <div class="profile-avatar"><span class="profile-icon-mask user-icon" aria-hidden="true"></span></div>
    <div><h2 id="profile-display-name">Ім’я не вказано</h2><p id="profile-display-telegram">Особисті дані ще не додано</p></div>
  </div>
  <button type="button" class="profile-edit-btn" id="edit-profile">Редагувати дані</button>
  <button type="button" class="profile-edit-btn profile-logout-btn" id="logout-btn">Вийти</button>
  <div class="profile-metrics">
    <div><strong id="profile-total">0</strong><span>Усього робіт</span></div>
    <div><strong id="profile-progress">0</strong><span>В процесі</span></div>
    <div><strong id="profile-done">0</strong><span>Виконано</span></div>
    <div class="profile-overdue"><strong id="profile-overdue">0</strong><span>Прострочено</span></div>
  </div>
</section>

<section class="telegram-card" id="telegram-card">
  <div>
    <h3>Нагадування в Telegram</h3>
    <p id="tg-status">Перевіряємо підключення…</p>
  </div>
  <div class="tg-actions">
    <button type="button" class="profile-edit-btn" id="tg-connect">Підключити бота</button>
    <button type="button" class="profile-edit-btn" id="tg-disconnect" hidden>Відключити</button>
  </div>
</section>

<section class="profile-kpis">
  <article class="profile-kpi"><h3>Загальна кількість отриманих балів <span class="profile-icon-mask grid-icon" aria-hidden="true"></span></h3><div class="profile-progress-line"><i id="profile-score-progress"></i></div><p id="profile-score-note">Оцінок ще немає — ще не нуль балів.</p></article>
  <article class="profile-kpi"><h3>Оцінено заданих робіт <span class="profile-icon-mask check-icon" aria-hidden="true"></span></h3><strong class="profile-big-number" id="profile-rated">0 із 0</strong><p id="profile-rated-note">Бали ще не внесено до жодної роботи.</p></article>
  <article class="profile-kpi"><h3>Очікують внесення балів <span class="profile-icon-mask clock-icon" aria-hidden="true"></span></h3><strong class="profile-big-number" id="profile-unrated">0</strong><p id="profile-unrated-note">Додайте отримані та максимальні бали.</p></article>
</section>

<section class="profile-table-card">
  <header class="profile-card-heading"><h3>Здані роботи <span id="profile-graded-count">0</span></h3><p id="profile-ungraded-summary">Оцінок ще немає</p></header>
  <div class="profile-table-wrap"><table class="profile-table"><thead><tr><th>РОБОТА / ПРЕДМЕТ</th><th>ДАТА</th><th>СТАТУС</th><th>ОТРИМАНО / МАКС.</th><th>ДІЯ</th></tr></thead><tbody id="profile-graded-list"></tbody></table></div>
  <footer class="profile-card-footer">Внести отримані та максимальні бали. Після збереження оцінку можна редагувати.</footer>
</section>

<section class="subject-grades">
  <header><h3>Бали за предметами</h3><p>Лише предмети із зданими роботами</p></header>
  <div class="subject-grade-grid" id="subject-grade-grid"></div>
  <p class="subject-grades-footer">Підсумок зміниться після внесення першої оцінки. Роботи без балів не враховуються у сумі.</p>
</section>`;
$('.main-content').appendChild(profileView);

function renderProfileHeader() {
  $('#profile-display-name').textContent = currentProfile
    ? `${currentProfile.firstName} ${currentProfile.lastName}`
    : 'Ім’я не вказано';
  $('#profile-display-telegram').textContent = currentProfile?.telegram || 'Telegram не вказано';
}

function renderProfileJournal() {
  const stats = WorkStats.getCounters(works).stats;
  $('#profile-total').textContent = stats.total;
  $('#profile-progress').textContent = stats.inProgress;
  $('#profile-done').textContent = stats.done;
  $('#profile-overdue').textContent = stats.overdue;

  const completedWorks = works.filter(work => work.status === STATUS.DONE);
  const gradedWorks = completedWorks.filter(hasGrade);
  const ungradedCount = completedWorks.length - gradedWorks.length;
  const totalScore = gradedWorks.reduce((sum, work) => sum + Number(work.score), 0);
  const totalMaxScore = gradedWorks.reduce((sum, work) => sum + Number(work.maxScore), 0);

  $('#profile-graded-count').textContent = completedWorks.length;
  $('#profile-score-progress').style.width = totalMaxScore
    ? `${Math.min(100, totalScore / totalMaxScore * 100)}%`
    : '0%';
  $('#profile-score-note').textContent = gradedWorks.length
    ? `${totalScore} отримано з ${totalMaxScore} можливих балів.`
    : 'Оцінок ще немає — ще не нуль балів.';
  $('#profile-rated').textContent = `${gradedWorks.length} із ${completedWorks.length}`;
  $('#profile-rated-note').textContent = gradedWorks.length
    ? `Оцінок внесено: ${gradedWorks.length}.`
    : 'Бали ще не внесено до жодної роботи.';
  $('#profile-unrated').textContent = ungradedCount;
  $('#profile-unrated-note').textContent = !completedWorks.length
    ? 'Здайте роботу, щоб додати оцінку.'
    : ungradedCount
      ? 'Додайте отримані та максимальні бали.'
      : 'Усі здані роботи оцінені.';
  $('#profile-ungraded-summary').textContent = !completedWorks.length
    ? 'Зданих робіт немає'
    : ungradedCount
      ? `Очікують оцінювання: ${ungradedCount}`
      : 'Усі роботи оцінені';

  $('#profile-graded-list').innerHTML = completedWorks.length
    ? completedWorks.map(work => {
      const isGraded = hasGrade(work);
      return `<tr>
        <td><strong>${escapeHtml(work.name)}</strong><small>${escapeHtml(work.subject)}</small></td>
        <td>${dateText(work.date)}</td>
        <td><span class="status-pill status-done">Здано</span></td>
        <td><b>${isGraded ? `${escapeHtml(work.score)} / ${escapeHtml(work.maxScore)}` : '— / —'}</b><small>${isGraded ? 'Бали внесено' : 'Бали не внесено'}</small></td>
        <td><button class="profile-grade-btn" type="button" data-grade-id="${escapeHtml(work.id)}">${isGraded ? 'Редагувати' : 'Внести бали'}</button></td>
      </tr>`;
    }).join('')
    : '<tr><td class="profile-empty" colspan="5">Зданих робіт поки немає.</td></tr>';

  const subjectGroups = completedWorks.reduce((groups, work) => {
    const group = groups.find(item => item.subject === work.subject);
    if (group) group.works.push(work);
    else groups.push({ subject: work.subject, works: [work] });
    return groups;
  }, []);

  $('#subject-grade-grid').innerHTML = subjectGroups.length
    ? subjectGroups.map(group => {
      const graded = group.works.filter(hasGrade);
      const score = graded.reduce((sum, work) => sum + Number(work.score), 0);
      const maxScore = graded.reduce((sum, work) => sum + Number(work.maxScore), 0);
      return `<article><h4>${escapeHtml(group.subject)}</h4><div><strong>${graded.length ? `${score} / ${maxScore}` : '—'}</strong><span>${group.works.length} зданих · ${graded.length} оцінених</span></div><p>${graded.length ? 'Підсумок за оціненими роботами' : 'Ще немає балів'}</p></article>`;
    }).join('')
    : '<p class="subject-empty">Зданих робіт поки немає.</p>';
}

/* ---------- Telegram-бот: підключення та синхронізація ---------- */

let telegramLinked = false;
let linkPollTimer = null;

function renderTelegramCard() {
  const status = $('#tg-status');
  if (cloud.mode === 'local') {
    status.textContent = 'Нагадування в Telegram стануть доступні після підключення Supabase (див. README).';
    $('#tg-connect').hidden = true;
    $('#tg-disconnect').hidden = true;
    return;
  }
  status.innerHTML = telegramLinked
    ? '<span class="tg-status-on">✅ Бот підключено.</span> Нагадування приходять у Telegram; здати роботу можна кнопкою прямо в боті, і сайт оновиться сам.'
    : 'Бот не підключено. Підключіть його, щоб отримувати нагадування про дедлайни (поле «Нагадати» у кожній роботі).';
  $('#tg-connect').hidden = telegramLinked;
  $('#tg-disconnect').hidden = !telegramLinked;
}

async function refreshTelegramStatus() {
  try {
    telegramLinked = await cloud.isTelegramLinked();
  } catch (error) { /* лишаємо попередній стан */ }
  if (telegramLinked) stopLinkPolling();
  renderTelegramCard();
}

function stopLinkPolling() {
  clearInterval(linkPollTimer);
  linkPollTimer = null;
}

// Після переходу в бота чекаємо підтвердження: Realtime + запасний опитувальник кожні 3 с (до 2 хв).
function startLinkPolling() {
  stopLinkPolling();
  const startedAt = Date.now();
  linkPollTimer = setInterval(async () => {
    if (Date.now() - startedAt > 120000) return stopLinkPolling();
    const wasLinked = telegramLinked;
    await refreshTelegramStatus();
    if (telegramLinked && !wasLinked) showToast('Бота підключено');
  }, 3000);
}

async function connectTelegram() {
  const bot = cloud.botUsername();
  if (!bot) {
    showToast('Вкажіть TELEGRAM_BOT_USERNAME у config.js');
    return;
  }
  const popup = window.open('about:blank', '_blank'); // відкриваємо одразу, щоб не заблокував браузер
  try {
    const code = await cloud.createLinkCode();
    const url = `https://t.me/${bot}?start=${code}`;
    if (popup) { popup.opener = null; popup.location.href = url; } else window.location.href = url;
    showToast('Натисніть «Start» у Telegram');
    startLinkPolling();
  } catch (error) {
    if (popup) popup.close();
    showToast(error.message || 'Не вдалося створити код підключення');
  }
}

async function disconnectTelegram() {
  try {
    await cloud.unlinkTelegram();
    telegramLinked = false;
    renderTelegramCard();
    showToast('Бота відключено');
  } catch (error) {
    showToast(error.message || 'Не вдалося відключити бота');
  }
}

// Перезавантаження даних з бази (після змін з боку бота чи іншого пристрою).
let resyncTimer = null;
let signedIn = false;

function scheduleResync() {
  clearTimeout(resyncTimer);
  resyncTimer = setTimeout(resyncFromCloud, 400);
}

async function resyncFromCloud() {
  if (!signedIn) return;
  if (pendingWrites > 0) return scheduleResync();
  try {
    WorkBackend.saveTasks(await cloud.fetchTasks());
    reloadWorks();
    refreshAll();
  } catch (error) { /* тимчасова помилка мережі — наступна подія оновить */ }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && signedIn) { scheduleResync(); refreshTelegramStatus(); }
});

function showProfile(show) {
  ['.stats-grid', '.toolbar', '.table-wrap', '.mobile-note'].forEach(selector => $(selector).hidden = show);
  profileView.hidden = !show;
  $('.search-box').hidden = show;
  $('#add-work').textContent = show ? '← До списку робіт' : '＋ Нова робота';
  $('#add-work').classList.toggle('back-to-works', show);
  $('h1').textContent = show ? 'Мій профіль' : 'Мої роботи';
  if (show) {
    renderProfileHeader();
    renderProfileJournal();
    renderTelegramCard();
    refreshTelegramStatus();
  }
  updateSubtitle();
}

// Оновлює все, що залежить від даних, на поточній сторінці.
function refreshAll() {
  render();
  if (isProfileOpen()) renderProfileJournal();
}

/* ---------- Навігація ---------- */

function setActiveNav(nav) {
  $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.nav === nav));
  $$('.subject').forEach(item => item.classList.remove('active'));
}

function resetChip(value = 'all') {
  currentChip = value;
  $$('.filter-chip').forEach(item => item.classList.toggle('selected', item.dataset.filter === value));
}

$$('.nav-item').forEach(button => button.addEventListener('click', () => {
  const nav = button.dataset.nav;
  setActiveNav(nav);
  showProfile(nav === 'profile');
  if (nav !== 'profile') {
    currentNav = nav;
    currentSubject = null;
    resetChip('all');
    render();
  }
}));

/* ---------- Реєстрація, вхід, вихід ---------- */

$('#profile-form').addEventListener('submit', async event => {
  event.preventDefault();
  const editing = !$('#cancel-profile-edit').hidden;
  const profile = validateProfile(editing);
  if (!profile) return;

  const submitButton = $('#save-profile');
  submitButton.disabled = true;
  try {
    if (editing) {
      await cloud.updateProfile({ firstName: profile.firstName, lastName: profile.lastName });
      currentProfile = { ...currentProfile, firstName: profile.firstName, lastName: profile.lastName };
      closeProfileForm();
      renderProfileHeader(); // лишаємось на сторінці профілю
      showToast('Профіль збережено');
    } else {
      await cloud.signUp(profile);
      await enterApp();
      showToast('Акаунт створено');
    }
  } catch (error) {
    $('#register-error').textContent = error.message || 'Не вдалося зберегти профіль';
  } finally {
    submitButton.disabled = false;
  }
});

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const telegram = normalizeTelegram($('#login-telegram').value);
  const pin = $('#login-pin').value;
  const error = $('#login-error');
  error.textContent = '';
  if (!telegram || !pin) {
    error.textContent = 'Введіть Telegram username і PIN.';
    return;
  }
  const submitButton = $('#login-submit');
  submitButton.disabled = true;
  try {
    await cloud.signIn(telegram, pin);
    await enterApp();
  } catch (err) {
    error.textContent = err.message || 'Не вдалося увійти';
  } finally {
    submitButton.disabled = false;
  }
});

$('#go-login').addEventListener('click', showLogin);
$('#go-register').addEventListener('click', () => openProfileForm(false));
$('#cancel-profile-edit').addEventListener('click', () => closeProfileForm());

async function logout() {
  signedIn = false;
  cloud.unsubscribeChanges();
  stopLinkPolling();
  telegramLinked = false;
  try { await cloud.signOut(); } catch (error) { /* локальну сесію все одно закриваємо */ }
  clearLocalCache();
  works = [];
  currentProfile = null;
  showProfile(false);
  $('.app-shell').hidden = true;
  showLogin();
}

profileView.addEventListener('click', event => {
  if (event.target.closest('#edit-profile')) openProfileForm(true);
  if (event.target.closest('#logout-btn')) logout();
  if (event.target.closest('#tg-connect')) connectTelegram();
  if (event.target.closest('#tg-disconnect')) disconnectTelegram();
  const gradeButton = event.target.closest('[data-grade-id]');
  if (gradeButton) {
    const work = works.find(item => String(item.id) === String(gradeButton.dataset.gradeId));
    if (work?.status === STATUS.DONE) openGradeModal(work);
  }
});

/* ---------- Форма оцінки ---------- */

$('#grade-form').addEventListener('submit', async event => {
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
  const work = works.find(item => String(item.id) === String(workId) && item.status === STATUS.DONE);
  if (!work) {
    closeGradeModal();
    showToast('Здану роботу не знайдено');
    return;
  }

  const snapshot = works.slice();
  const result = WorkBackend.submitTask({ id: work.id, score, maxScore });
  if (!result.ok) {
    showToast(result.error.message || 'Не вдалося зберегти бали');
    return;
  }

  reloadWorks();
  closeGradeModal();
  refreshAll();
  try {
    await syncWrite(() => cloud.saveTask(result.task));
    showToast('Бали збережено');
  } catch (error) {
    rollback(snapshot, error.message || 'Не вдалося зберегти в базі даних');
  }
});

/* ---------- Старт ---------- */

// Завантажує профіль і роботи поточного користувача з бази даних та показує застосунок.
async function enterApp() {
  currentProfile = await cloud.fetchProfile();
  WorkBackend.saveTasks(await cloud.fetchTasks()); // кеш повністю замінюється даними з бази
  reloadWorks();

  currentNav = 'all';
  currentSubject = null;
  $('#search').value = '';
  resetChip('all');
  setActiveNav('all');
  showProfile(false);

  $('#profile-registration').hidden = true;
  $('#login-screen').hidden = true;
  $('#boot-screen').hidden = true;
  $('.app-shell').hidden = false;
  render();

  signedIn = true;
  cloud.subscribeChanges({ onTasks: scheduleResync, onLink: refreshTelegramStatus });
}

async function bootstrap() {
  wipeLegacyStorage();
  if (cloud.configError) {
    $('#boot-title').textContent = 'Немає зв’язку з Supabase';
    $('#boot-text').textContent = cloud.configError;
    return;
  }
  $('#demo-banner').hidden = cloud.mode !== 'local';
  try {
    if (await cloud.getSession()) await enterApp();
    else showLogin();
  } catch (error) {
    console.error(error);
    try { await cloud.signOut(); } catch (e) { /* ігноруємо */ }
    clearLocalCache();
    showLogin();
    showToast(error.message || 'Не вдалося завантажити дані');
  }
  $('#boot-screen').hidden = true;
}

bootstrap();