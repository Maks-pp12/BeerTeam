// ===== Логіка оцінювання =====
// Очікувана структура роботи:
// { id, title, subject, completed: boolean, score: number|null, maxScore: number|null }
// completed === true означає, що роботу здано.

const STORAGE_KEY = 'tasks'; // замініть на ключ, який уже використовує проєкт

const isEmpty = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

// Число або NaN. Приймає рядки з інпутів, зокрема "7,5".
function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v !== 'string') return NaN;
  const n = Number(v.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

const round = (n) => Math.round(n * 100) / 100;

// -> { valid, error, score, maxScore }
function validateGrade(score, maxScore) {
  const fail = (error) => ({ valid: false, error, score: null, maxScore: null });

  if (isEmpty(score) && isEmpty(maxScore)) {
    return { valid: true, error: null, score: null, maxScore: null };
  }
  if (isEmpty(score) || isEmpty(maxScore)) return fail('Заповніть обидва поля або залиште обидва порожніми');

  const s = toNumber(score);
  const m = toNumber(maxScore);
  if (Number.isNaN(s) || Number.isNaN(m)) return fail('Бали повинні бути числами');
  if (s < 0) return fail('Отримані бали не можуть бути від’ємними');
  if (m <= 0) return fail('Максимальна кількість балів повинна бути більшою за нуль');
  if (s > m) return fail('Отримані бали не можуть перевищувати максимальні');

  return { valid: true, error: null, score: s, maxScore: m };
}

function isGraded(task) {
  const r = validateGrade(task.score, task.maxScore);
  return r.valid && r.score !== null; // 0 балів — теж оцінка
}

function getCompletedTasks(tasks = []) {
  return Array.isArray(tasks) ? tasks.filter((t) => t && t.completed === true) : [];
}

function getGradeStats(tasks = []) {
  const completed = getCompletedTasks(tasks);
  const graded = completed.filter(isGraded);
  const bySubject = new Map();
  let totalScore = 0;
  let totalMaxScore = 0;

  for (const task of graded) {
    const { score, maxScore } = validateGrade(task.score, task.maxScore);
    const name = task.subject || 'Без предмета';
    const item = bySubject.get(name) || { subject: name, score: 0, maxScore: 0 };
    item.score = round(item.score + score);
    item.maxScore = round(item.maxScore + maxScore);
    bySubject.set(name, item);
    totalScore = round(totalScore + score);
    totalMaxScore = round(totalMaxScore + maxScore);
  }

  return {
    completedCount: completed.length,
    gradedCount: graded.length,
    pendingCount: completed.length - graded.length,
    totalScore,
    totalMaxScore,
    bySubject: [...bySubject.values()],
  };
}

// -> масив робіт або null, якщо дані пошкоджені чи сховище недоступне
function readStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function loadTasks() {
  return readStorage() || [];
}

function saveTasks(tasks) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}

// Додає, редагує або очищає (обидва поля порожні) оцінку.
// -> { success, error, task }
function setGrade(taskId, score, maxScore) {
  const fail = (error) => ({ success: false, error, task: null });
  const result = validateGrade(score, maxScore);
  if (!result.valid) return fail(result.error);

  const tasks = readStorage();
  if (tasks === null) return fail('Не вдалося прочитати збережені дані');

  const task = tasks.find((t) => t && String(t.id) === String(taskId));
  if (!task) return fail('Роботу не знайдено');

  task.score = result.score;
  task.maxScore = result.maxScore;
  if (!saveTasks(tasks)) return fail('Не вдалося зберегти оцінку');

  return { success: true, error: null, task };
}
