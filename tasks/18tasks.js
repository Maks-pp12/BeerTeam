/* ЗдайВчасно — бекенд (localStorage). Єдиний ключ: workTrackerWorksV3 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'workTrackerWorksV3';
  // Ключі старих версій: читаємо лише для міграції, НІКОЛИ не видаляємо.
  const LEGACY_KEYS = ['workTrackerWorksV2', 'workTrackerWorks', 'tasks'];

  const STATUS = { IN_PROGRESS: 'В процесі', DONE: 'Виконано' };
  const TYPES = ['Лабораторна', 'Практична', 'Інше'];
  const PRIORITIES = ['Низький', 'Середній', 'Високий'];

  function generateId() {
    return 'work-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function toNumberOrNull(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function validateName(name) {
    return typeof name === 'string' && name.trim().length > 0;
  }

  // Приводить будь-який запис (новий або старий) до формату фронтенду.
  function normalizeTask(raw) {
    raw = raw || {};
    const doneFlag = raw.done === true || raw.completed === true;
    let status = raw.status;
    if (status !== STATUS.IN_PROGRESS && status !== STATUS.DONE) {
      status = doneFlag ? STATUS.DONE : STATUS.IN_PROGRESS;
    }
    const type = TYPES.includes(raw.type) ? raw.type : 'Лабораторна';
    const priority = PRIORITIES.includes(raw.priority) ? raw.priority : 'Середній';

    return Object.assign({}, raw, {
      id: raw.id !== undefined && raw.id !== null && raw.id !== '' ? String(raw.id) : generateId(),
      name: String(raw.name ?? raw.title ?? raw.taskName ?? '').trim(),
      subject: raw.subject ?? '',
      type,
      date: raw.date ?? raw.deadline ?? raw.dueDate ?? '',
      time: raw.time ?? '23:59',
      status,
      priority,
      score: toNumberOrNull(raw.score),
      maxScore: toNumberOrNull(raw.maxScore ?? raw.max_score),
      notes: raw.notes ?? raw.note ?? ''
    });
  }

  function readJson(key) {
    try {
      const text = localStorage.getItem(key);
      if (!text) return null;
      const data = JSON.parse(text);
      return Array.isArray(data) ? data : null;
    } catch (e) {
      console.error('Не вдалося прочитати', key, e);
      return null;
    }
  }

  // Завантаження + одноразова міграція зі старих ключів (старі дані лишаються).
  function loadTasks() {
    let list = readJson(STORAGE_KEY);
    if (list === null) {
      for (const key of LEGACY_KEYS) {
        const legacy = readJson(key);
        if (legacy && legacy.length) { list = legacy; break; }
      }
      if (list !== null) {
        saveTasks(list.map(normalizeTask).filter(t => validateName(t.name)));
      }
    }
    return (list || [])
      .map(normalizeTask)
      .filter(t => validateName(t.name));
  }

  function saveTasks(tasks) {
    try {
      const clean = (tasks || []).map(normalizeTask).filter(t => validateName(t.name));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      return true;
    } catch (e) {
      console.error('Не вдалося зберегти роботи', e);
      return false;
    }
  }

  // Повертає створену роботу або null, якщо назва порожня / лише пробіли.
  function createTask(data) {
    data = data || {};
    if (!validateName(data.name)) return null;
    return normalizeTask({
      id: data.id || generateId(),
      name: data.name.trim(),
      subject: data.subject,
      type: data.type,
      date: data.date,
      time: data.time || '23:59',
      status: data.status,
      priority: data.priority,
      score: data.score,
      maxScore: data.maxScore,
      notes: data.notes
    });
  }

  // Додає нову або оновлює наявну (за id). Повертає збережену роботу або null.
  function upsertTask(data) {
    const task = createTask(data);
    if (!task) return null;
    const tasks = loadTasks();
    const i = tasks.findIndex(t => String(t.id) === task.id);
    if (i >= 0) tasks[i] = Object.assign({}, tasks[i], task); else tasks.push(task);
    return saveTasks(tasks) ? task : null;
  }

  function toggleStatus(id) {
    const tasks = loadTasks();
    const t = tasks.find(x => String(x.id) === String(id));
    if (!t) return null;
    t.status = t.status === STATUS.DONE ? STATUS.IN_PROGRESS : STATUS.DONE;
    return saveTasks(tasks) ? t : null;
  }

  function deleteTask(id) {
    const tasks = loadTasks();
    const next = tasks.filter(t => String(t.id) !== String(id));
    if (next.length === tasks.length) return false;
    return saveTasks(next);
  }

  // Швидка самоперевірка в консолі: WorkBackend.selfTest()
  function selfTest() {
    const backup = localStorage.getItem(STORAGE_KEY);
    const results = [];
    const check = (name, ok) => results.push((ok ? '✔ ' : '✘ ') + name);
    try {
      localStorage.removeItem(STORAGE_KEY);
      check('порожня назва відхиляється', createTask({ name: '' }) === null);
      check('назва з пробілів відхиляється', createTask({ name: '   ' }) === null);
      const t = upsertTask({ name: ' Тест ', subject: 'Бази даних', date: '2026-12-10' });
      check('створення', !!t && t.name === 'Тест' && typeof t.id === 'string');
      check('завантаження', loadTasks().length === 1);
      check('зміна статусу', toggleStatus(t.id).status === STATUS.DONE);
      check('редагування за id', upsertTask({ id: t.id, name: 'Нова назва' }).name === 'Нова назва' && loadTasks().length === 1);
      check('видалення', deleteTask(t.id) === true && loadTasks().length === 0);
    } finally {
      if (backup === null) localStorage.removeItem(STORAGE_KEY); else localStorage.setItem(STORAGE_KEY, backup);
    }
    console.log(results.join('\n'));
    return results;
  }

  global.WorkBackend = {
    STORAGE_KEY, STATUS, TYPES, PRIORITIES,
    createTask, upsertTask, loadTasks, saveTasks, deleteTask,
    toggleStatus, validateName, normalizeTask, selfTest
  };
})(window);
