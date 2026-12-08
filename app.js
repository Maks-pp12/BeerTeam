import { createTask, deleteTask, loadTasks, saveTasks } from './tasks.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const PROFILE_STORAGE_KEY = 'zday-vchasno-profile';

function loadProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem(PROFILE_STORAGE_KEY));
    if (profile && typeof profile === 'object') return profile;
  } catch (error) {
    return null;
  }
  return null;
}

let currentProfile = loadProfile();

function normalizeTelegram(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
}

function hasGrade(work) {
  return String(work.score ?? '').trim() !== '' &&
    String(work.maxScore ?? '').trim() !== '';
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

function validateProfile() {
  const firstName = $('#profile-first-name').value.trim();
  const lastName = $('#profile-last-name').value.trim();
  const telegram = $('#profile-telegram').value.trim();
  let valid = true;

  const setError = (fieldId, message) => {
    const input = $(fieldId === 'first-name-error' ? '#profile-first-name' : fieldId === 'last-name-error' ? '#profile-last-name' : '#profile-telegram');
    const error = $(`#${fieldId}`);
    error.textContent = message;
    input.classList.toggle('invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (message) valid = false;
  };

  setError('first-name-error', firstName ? '' : 'Введіть ім’я');
  setError('last-name-error', lastName ? '' : 'Введіть прізвище');

  if (telegram) {
    const telegramValue = telegram.replace(/^@/, '');
    const telegramValid = /^[A-Za-z0-9][A-Za-z0-9_]{4,31}$/.test(telegramValue);
    setError('telegram-error', telegramValid ? '' : 'Введіть Telegram username у форматі @username (5–32 символи)');
  } else {
    setError('telegram-error', '');
  }

  return valid ? { firstName, lastName, telegram: normalizeTelegram(telegram) } : null;
}

function openProfileForm(editing = false) {
  $('#registration-title').textContent = editing ? 'Редагувати особисті дані' : 'Реєстрація профілю';
  $('.registration-lead').textContent = editing
    ? 'Оновіть ім’я, прізвище або Telegram username.'
    : 'Вкажіть свої дані, щоб створити профіль.';
  $('#save-profile').textContent = editing ? 'Зберегти зміни' : 'Створити профіль';
  $('#cancel-profile-edit').hidden = !editing;
  $('#profile-first-name').value = editing ? currentProfile?.firstName || '' : '';
  $('#profile-last-name').value = editing ? currentProfile?.lastName || '' : '';
  $('#profile-telegram').value = editing ? currentProfile?.telegram || '' : '';
  ['first-name-error', 'last-name-error', 'telegram-error'].forEach(id => {
    $(`#${id}`).textContent = '';
  });
  $$('#profile-form input').forEach(input => {
    input.classList.remove('invalid');
    input.setAttribute('aria-invalid', 'false');
  });
  $('#profile-registration').hidden = false;
  setTimeout(() => $('#profile-first-name').focus(), 0);
}

function closeProfileForm() {
  $('#profile-registration').hidden = true;
}

function createDefaultWorks() {
  return [
    { ...createTask('Лабораторна №4 — Алгоритми Краскала і Прима', 'Дискретна математика', '2026-12-06', 'Лабораторна', false), time: '23:59', priority: 'Високий', score: '', maxScore: '', notes: '' },
    { ...createTask('Практична №7 — Нормалізація БД', 'Бази даних', '2026-12-09', 'Практична', false), time: '18:00', priority: 'Середній', score: '', maxScore: '', notes: '' },
    { ...createTask('Лабораторна №3 — Багатопоточність', 'Операційні системи', '2026-12-03', 'Лабораторна', false), time: '23:59', priority: 'Високий', score: '', maxScore: '', notes: '' },
    { ...createTask('Практична №5 — Невизначені інтеграли', 'Вища математика', '2026-12-05', 'Практична', false), time: '23:59', priority: 'Низький', score: '', maxScore: '', notes: '' },
    { ...createTask('Лабораторна №2 — Робота з Git', 'Основи програмування', '2026-12-01', 'Лабораторна', true), time: '23:59', priority: 'Середній', score: '', maxScore: '', notes: '' },
    { ...createTask('Практична №4 — Обхід графів', 'Дискретна математика', '2026-12-08', 'Практична', true), time: '18:00', priority: 'Низький', score: '', maxScore: '', notes: '' }
  ];
}

function initWorks() {
  const stored = loadTasks();
  if (stored.length > 0) {
    return stored.map(task => ({
      ...task,
      title: task.title || task.name || '',
      deadline: task.deadline || task.date || toIsoDate(new Date()),
      completed: typeof task.completed === 'boolean' ? task.completed : task.status === 'Виконано',
      time: task.time || '23:59',
      priority: task.priority || 'Середній',
      score: task.score || '',
      maxScore: task.maxScore || '',
      notes: task.notes || ''
    }));
  }
  const defaults = createDefaultWorks();
  saveTasks(defaults);
  return defaults;
}

let works = initWorks();
let currentFilter = 'active';
let selectedType = 'Лабораторна';
let selectedPriority = 'Середній';
let selectedStatus = 'В процесі';
let pendingDeleteId = null;

const dateText = (value) => {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short' }).format(date).replace('.', '');
};

function toIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function pluralDays(days) {
  const mod10 = days % 10;
  const mod100 = days % 100;
  if (mod10 === 1 && mod100 !== 11) return `${days} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${days} дні`;
  return `${days} днів`;
}

function getWorkDeadlineInfo(work) {
  if (work.completed) {
    return { isOverdue: false, className: 'status-done', label: 'Здано' };
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = work.deadline.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const diffDays = Math.round((target - todayStart) / 86400000);

  if (diffDays < 0) {
    return {
      isOverdue: true,
      className: 'status-late',
      label: `Прострочено на ${pluralDays(Math.abs(diffDays))}`
    };
  }
  if (diffDays === 0) {
    return { isOverdue: false, className: 'status-soon', label: 'Сьогодні' };
  }
  if (diffDays === 1) {
    return { isOverdue: false, className: 'status-soon', label: 'Завтра' };
  }
  if (diffDays === 2) {
    return { isOverdue: false, className: 'status-soon', label: 'Післязавтра' };
  }
  return {
    isOverdue: false,
    className: 'status-future',
    label: `Через ${pluralDays(diffDays)}`
  };
}

function updateSubtitle() {
  if ($('h1').textContent === 'Мій профіль') {
    $('.subtitle').textContent = 'Отримані бали та результати здач — в одному місці';
    return;
  }

  const now = new Date();
  const formatted = new Intl.DateTimeFormat('uk-UA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(now);
  const todayText = formatted.charAt(0).toUpperCase() + formatted.slice(1);

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const upcomingDiffs = works
    .filter(w => !w.completed && w.deadline)
    .map(w => {
      const [y, m, d] = w.deadline.split('-').map(Number);
      const target = new Date(y, m - 1, d);
      return Math.round((target - todayStart) / 86400000);
    })
    .filter(diff => diff >= 0)
    .sort((a, b) => a - b);

  let deadlineText = 'активних дедлайнів немає';
  if (upcomingDiffs.length > 0) {
    const nearest = upcomingDiffs[0];
    if (nearest === 0) deadlineText = 'найближчий дедлайн сьогодні';
    else if (nearest === 1) deadlineText = 'найближчий дедлайн завтра';
    else deadlineText = `найближчий дедлайн через ${pluralDays(nearest)}`;
  }

  $('.subtitle').textContent = `${todayText} · ${deadlineText}`;
}

function render() {
  const now = new Date();
  const todayIso = toIsoDate(now);
  const weekEndIso = toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6));

  const search = $('#search').value.trim().toLowerCase();
  let filtered = works.filter(work => {
    const matchesSearch = !search || `${work.title} ${work.subject}`.toLowerCase().includes(search);
    const matchesFilter = currentFilter === 'all' ||
      (currentFilter === 'done' ? work.completed :
      currentFilter === 'active' ? !work.completed :
      currentFilter === 'overdue' ? getWorkDeadlineInfo(work).isOverdue :
      currentFilter === 'today' ? !work.completed && work.deadline === todayIso :
      currentFilter === 'week' ? !work.completed && work.deadline >= todayIso && work.deadline <= weekEndIso :
      !work.completed && work.type === currentFilter);
    return matchesSearch && matchesFilter;
  });

  const sort = $('#sort').value;
  filtered.sort((a, b) => {
    if (sort === 'date') return `${a.deadline} ${a.time || ''}`.localeCompare(`${b.deadline} ${b.time || ''}`);
    if (sort === 'date-desc') return `${b.deadline} ${b.time || ''}`.localeCompare(`${a.deadline} ${a.time || ''}`);
    if (sort === 'name') return a.title.localeCompare(b.title, 'uk', { numeric: true });
    if (sort === 'priority') return ['Високий', 'Середній', 'Низький'].indexOf(a.priority) - ['Високий', 'Середній', 'Низький'].indexOf(b.priority);
    return String(a.id).localeCompare(String(b.id));
  });

  $('#work-list').innerHTML = filtered.map(work => {
    const info = getWorkDeadlineInfo(work);
    const isDone = work.completed;
    return `
    <tr class="${isDone ? 'completed' : ''}" data-id="${escapeHtml(work.id)}">
      <td>
        <button class="submit-work-btn ${isDone ? 'is-done' : ''}" type="button" data-action="toggle-done">
          ${isDone ? '✓ Здано' : 'Здано'}
        </button>
      </td>
      <td><div class="work-title">${escapeHtml(work.title)}</div><div class="work-subtitle">${escapeHtml(work.subject)} · ${escapeHtml(work.type)}</div></td>
      <td><div>${dateText(work.deadline)}</div></td>
      <td><span class="status-pill ${info.className}">${info.label}</span></td>
      <td class="priority">${escapeHtml(work.priority)}</td>
      <td>${hasGrade(work) ? `<button class="grade-btn">${escapeHtml(work.score)}/${escapeHtml(work.maxScore)}</button>` : '<span>—</span>'}</td>
      <td><div class="row-actions">
        <button class="edit-btn" type="button" aria-label="Редагувати роботу" title="Редагувати">✎</button>
        <button class="delete-btn" type="button" aria-label="Видалити роботу" title="Видалити">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 4v5m4-5v5"/></svg>
        </button>
      </div></td>
    </tr>`;
  }).join('');

  $('#empty-state').hidden = filtered.length > 0;
  updateStats();
  updateSubtitle();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function updateStats() {
  const now = new Date();
  const todayIso = toIsoDate(now);
  const weekEndIso = toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6));

  const total = works.length;
  const done = works.filter(w => w.completed).length;
  const overdue = works.filter(w => getWorkDeadlineInfo(w).isOverdue).length;
  const progress = works.filter(w => !w.completed && !getWorkDeadlineInfo(w).isOverdue).length;
  const activeCount = works.filter(w => !w.completed).length;
  const todayCount = works.filter(w => !w.completed && w.deadline === todayIso).length;
  const weekCount = works.filter(w => !w.completed && w.deadline >= todayIso && w.deadline <= weekEndIso).length;

  $('#stat-total').textContent = total;
  $('#stat-progress').textContent = progress;
  $('#stat-done').textContent = done;
  $('#stat-overdue').textContent = overdue;
  $('#nav-all').textContent = activeCount;
  $('#nav-today').textContent = todayCount;
  $('#nav-week').textContent = weekCount;
  $('#nav-done').textContent = done;
  $('#nav-overdue').textContent = overdue;
}

function chooseSegment(container, attribute, value) {
  $$(`[${attribute}]`, $(container)).forEach(button => button.classList.toggle('chosen', button.getAttribute(attribute) === value));
}

function openModal(work = null) {
  $('#modal-title').textContent = work ? 'Редагувати роботу' : 'Нова робота';
  $('#work-id').value = work?.id || '';
  $('#work-name').value = work?.title || '';
  $('#work-subject').value = work?.subject || 'Дискретна математика';
  $('#reminder').value = 'За 2 дні';
  $('#work-date').value = work?.deadline || toIsoDate(new Date());
  $('#work-time').value = work?.time || '23:59';
  $('#score').value = work?.score ?? '';
  $('#max-score').value = work?.maxScore ?? '';
  $('#score-error').textContent = '';
  $('#max-score-error').textContent = '';
  $('#notes').value = work?.notes || '';
  selectedType = work?.type || 'Лабораторна';
  selectedPriority = work?.priority || 'Середній';
  selectedStatus = work?.completed ? 'Виконано' : 'В процесі';
  chooseSegment('#type-options', 'data-type', selectedType);
  chooseSegment('#priority-options', 'data-priority', selectedPriority);
  chooseSegment('#status-options', 'data-status', selectedStatus);
  $('#modal-backdrop').hidden = false;
  setTimeout(() => $('#work-name').focus(), 0);
}

function closeModal() {
  $('#modal-backdrop').hidden = true;
}

function openDeleteConfirm(work) {
  pendingDeleteId = work.id;
  $('#delete-work-name').textContent = work.title;
  $('#delete-confirm-backdrop').hidden = false;
  setTimeout(() => $('#cancel-delete').focus(), 0);
}

function closeDeleteConfirm() {
  $('#delete-confirm-backdrop').hidden = true;
  pendingDeleteId = null;
}

function openGradeModal(work) {
  $('#grade-work-id').value = work.id;
  $('#grade-work-context').textContent = `${work.title} · ${work.subject}`;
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

function deletePendingWork() {
  if (pendingDeleteId === null) return;
  const work = works.find(item => String(item.id) === String(pendingDeleteId));
  if (!work) {
    closeDeleteConfirm();
    return;
  }

  try {
    deleteTask(work.id);
  } catch (error) {
    showToast(error.message || 'Не вдалося видалити роботу');
    return;
  }

  works = works.filter(item => String(item.id) !== String(pendingDeleteId));
  closeDeleteConfirm();
  render();
  showToast('Роботу видалено');
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

$('#search').addEventListener('input', render);
$('#sort').addEventListener('change', render);
$('#add-work').addEventListener('click', () => {
  if ($('h1').textContent === 'Мій профіль') {
    showProfile(false);
    $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.nav === 'all'));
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
  currentFilter = button.dataset.filter;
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
}));

$('#work-form').addEventListener('submit', event => {
  event.preventDefault();

  const title = $('#work-name').value;
  const subject = $('#work-subject').value;
  const deadline = $('#work-date').value;
  const completed = selectedStatus === 'Виконано';
  const id = $('#work-id').value;
  const gradeError = validateGrade($('#score').value, $('#max-score').value);
  $('#score-error').textContent = gradeError?.scoreError || '';
  $('#max-score-error').textContent = gradeError?.maxScoreError || '';
  if (gradeError) {
    showToast(gradeError.message);
    return;
  }

  try {
    const validatedTask = createTask(title, subject, deadline, selectedType, completed);
    const work = {
      ...validatedTask,
      id: id || validatedTask.id,
      time: $('#work-time').value,
      priority: selectedPriority,
      score: $('#score').value,
      maxScore: $('#max-score').value,
      notes: $('#notes').value
    };

    if (id) {
      works = works.map(item => String(item.id) === String(id) ? work : item);
    } else {
      works.push(work);
    }

    saveTasks(works);
    closeModal();
    render();
    showToast(id ? 'Роботу оновлено' : 'Роботу додано');
  } catch (error) {
    showToast(error.message || 'Помилка збереження роботи');
  }
});

$('#work-list').addEventListener('click', event => {
  const doneBtn = event.target.closest('[data-action="toggle-done"]');
  if (doneBtn) {
    const row = doneBtn.closest('tr');
    const work = works.find(item => String(item.id) === String(row.dataset.id));
    if (!work) return;
    work.completed = !work.completed;
    saveTasks(works);
    render();
    showToast(work.completed ? 'Роботу позначено як здану' : 'Роботу повернуто до незданих');
    return;
  }

  const editButton = event.target.closest('.edit-btn');
  if (editButton) {
    const row = editButton.closest('tr');
    const work = works.find(item => String(item.id) === String(row.dataset.id));
    if (work) openModal(work);
    return;
  }

  const deleteButton = event.target.closest('.delete-btn');
  if (deleteButton) {
    const row = deleteButton.closest('tr');
    const work = works.find(item => String(item.id) === String(row.dataset.id));
    if (work) openDeleteConfirm(work);
  }
});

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
  <div class="profile-metrics">
    <div><strong id="profile-total">6</strong><span>Усього робіт</span></div>
    <div><strong id="profile-progress">3</strong><span>В процесі</span></div>
    <div><strong id="profile-done">2</strong><span>Виконано</span></div>
    <div class="profile-overdue"><strong id="profile-overdue">1</strong><span>Прострочено</span></div>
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

function renderProfileJournal() {
  const completedWorks = works.filter(work => work.completed);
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
        <td><strong>${escapeHtml(work.title)}</strong><small>${escapeHtml(work.subject)}</small></td>
        <td>${dateText(work.deadline)}</td>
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

function showProfile(show) {
  ['.stats-grid','.toolbar','.table-wrap','.mobile-note'].forEach(selector => $(selector).hidden = show);
  profileView.hidden = !show;
  $('.search-box').hidden = show;
  $('#add-work').textContent = show ? '← До списку робіт' : '＋ Нова робота';
  $('#add-work').classList.toggle('back-to-works', show);
  if (show) {
    renderProfileJournal();
    $('h1').textContent = 'Мій профіль';
    $('#profile-display-name').textContent = currentProfile
      ? `${currentProfile.firstName} ${currentProfile.lastName}`
      : 'Ім’я не вказано';
    $('#profile-display-telegram').textContent = currentProfile?.telegram || 'Telegram не вказано';
    $('#profile-done').textContent = works.filter(w => w.completed).length;
    $('#profile-progress').textContent = works.filter(w => !w.completed && !getWorkDeadlineInfo(w).isOverdue).length;
    $('#profile-total').textContent = works.length;
    $('#profile-overdue').textContent = works.filter(w => getWorkDeadlineInfo(w).isOverdue).length;
  } else {
    $('h1').textContent = 'Мої роботи';
  }
  updateSubtitle();
}

$$('.nav-item').forEach(button => button.addEventListener('click', () => {
  $$('.nav-item').forEach(item => item.classList.remove('active'));
  $$('.subject').forEach(item => item.classList.remove('active'));
  button.classList.add('active');
  const nav = button.dataset.nav;
  showProfile(nav === 'profile');
  if (nav !== 'profile') {
    if (nav === 'all') $('#search').value = '';
    currentFilter = ['done', 'today', 'week', 'overdue'].includes(nav) ? nav : 'active';
    $$('.filter-chip').forEach(item => item.classList.toggle('selected', item.dataset.filter === currentFilter));
    render();
  } 
}));

$$('.subject').forEach(button => button.addEventListener('click', () => {
  $$('.nav-item').forEach(item => item.classList.remove('active'));
  $$('.subject').forEach(item => item.classList.remove('active'));
  button.classList.add('active');
  showProfile(false);
  currentFilter = 'active';
  $$('.filter-chip').forEach(item => item.classList.toggle('selected', item.dataset.filter === 'active'));
  $('#search').value = button.dataset.subject;
  render();
}));

$('#profile-form').addEventListener('submit', event => {
  event.preventDefault();
  const profile = validateProfile();
  if (!profile) return;

  currentProfile = profile;
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  closeProfileForm();
  $('.app-shell').hidden = false;
  showProfile(false);
  $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.nav === 'all'));
  showToast('Профіль збережено');
});

$('#cancel-profile-edit').addEventListener('click', () => closeProfileForm());
profileView.addEventListener('click', event => {
  if (event.target.closest('#edit-profile')) openProfileForm(true);
  const gradeButton = event.target.closest('[data-grade-id]');
  if (gradeButton) {
    const work = works.find(item => String(item.id) === String(gradeButton.dataset.gradeId));
    if (work?.completed) openGradeModal(work);
  }
});

$('#grade-form').addEventListener('submit', event => {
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
  const work = works.find(item => String(item.id) === String(workId) && item.completed);
  if (!work) {
    closeGradeModal();
    showToast('Здану роботу не знайдено');
    return;
  }

  const updatedWorks = works.map(item => String(item.id) === String(workId)
    ? { ...item, score, maxScore }
    : item);
  try {
    saveTasks(updatedWorks);
  } catch (error) {
    showToast(error.message || 'Не вдалося зберегти бали');
    return;
  }

  works = updatedWorks;
  closeGradeModal();
  render();
  renderProfileJournal();
  showToast('Бали збережено');
});

if (currentProfile?.firstName && currentProfile?.lastName) {
  closeProfileForm();
  $('.app-shell').hidden = false;
} else {
  $('.app-shell').hidden = true;
  openProfileForm(false);
}

render();