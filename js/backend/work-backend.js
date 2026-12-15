/* Підключається звичайним <script> після deadline-sorting.js: створює window.WorkBackend. */
/* ЗдайВчасно — бекенд (localStorage). Єдиний ключ: workTrackerWorksV3 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'workTrackerWorksV3';
  // Ключі старих версій: читаємо лише для міграції, НІКОЛИ не видаляємо.
  const LEGACY_KEYS = ['zday-vchasno-tasks', 'workTrackerWorksV2', 'workTrackerWorks', 'tasks'];

  const STATUS = { IN_PROGRESS: 'В процесі', DONE: 'Виконано' };
  const TYPES = ['Лабораторна', 'Практична', 'Інше'];
  const PRIORITIES = ['Низький', 'Середній', 'Високий'];

  // UUID v4 — такий формат id потрібен базі даних (Supabase).
  function generateId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') return global.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  function toNumberOrNull(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function validateName(name) {
    return typeof name === 'string' && name.trim().length > 0;
  }

  const MONTHS_LOC = ['січні', 'лютому', 'березні', 'квітні', 'травні', 'червні',
    'липні', 'серпні', 'вересні', 'жовтні', 'листопаді', 'грудні'];

  function isLeapYear(y) {
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }

  function daysInMonth(year, month) { // month: 1..12
    return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }

  // Перевіряє формат YYYY-MM-DD і фактичне існування дати (місяці, високосні роки).
  // Повертає { ok: true } або { ok: false, message: '...' }.
  function validateDate(value) {
    const text = String(value ?? '').trim();
    if (!text) return { ok: false, message: 'Вкажіть дедлайн.' };
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!m) return { ok: false, message: 'Невірний формат дати. Використовуйте формат РРРР-ММ-ДД.' };
    const y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12) {
      return { ok: false, message: 'Невірний місяць: ' + m[2] + '. Місяць має бути від 01 до 12.' };
    }
    const max = daysInMonth(y, mo);
    if (d < 1 || d > max) {
      return {
        ok: false,
        message: 'Дати ' + m[3] + '.' + m[2] + '.' + m[1] + ' не існує: у ' + MONTHS_LOC[mo - 1] + ' ' + y + ' року лише ' + max + ' днів.'
      };
    }
    return { ok: true };
  }

  // true, якщо дедлайн (за датою) уже минув. Для неіснуючої дати — false.
  function isPastDeadline(date) {
    const DS = global.DeadlineSorting;
    if (!DS) return false;
    const day = DS.toDayNumber(date);
    return day !== null && day < DS.toDayNumber(DS.getToday());
  }

  const OVERDUE_MESSAGE = 'Прострочену роботу вже не можна здати.';

  // Повна перевірка даних роботи. Повертає null (все гаразд) або { field, message }.
  function validateTaskData(data) {
    data = data || {};
    if (!validateName(data.name)) return { field: 'name', message: 'Введіть назву роботи (не лише пробіли).' };
    const d = validateDate(data.date);
    if (!d.ok) return { field: 'date', message: d.message };
    return null;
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
      date: String(raw.date ?? raw.deadline ?? raw.dueDate ?? '').trim(),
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
      // Повідомляємо інтерфейс (лічильники тощо), що дані змінилися
      try {
        if (typeof global.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
          global.dispatchEvent(new CustomEvent('works:changed', { detail: { count: clean.length } }));
        }
      } catch (e) { /* подія не критична */ }
      return true;
    } catch (e) {
      console.error('Не вдалося зберегти роботи', e);
      return false;
    }
  }

  // Повертає створену роботу або null, якщо назва порожня або дата некоректна.
  // Причину помилки дивіться через validateTaskData() / submitTask().
  function createTask(data) {
    data = data || {};
    if (validateTaskData(data)) return null;
    return normalizeTask({
      id: data.id || generateId(),
      name: data.name.trim(),
      subject: data.subject,
      type: data.type,
      date: String(data.date).trim(),
      time: data.time || '23:59',
      status: data.status,
      priority: data.priority,
      score: data.score,
      maxScore: data.maxScore,
      notes: data.notes
    });
  }

  // Основна функція для форми: додає нову або редагує наявну (за id).
  // Повертає { ok: true, task } або { ok: false, error: { field, message } }.
  // При помилці localStorage НЕ змінюється.
  function submitTask(data) {
    // Поля зі значенням undefined ігноруємо, щоб вони не затирали збережені дані при частковому редагуванні.
    data = Object.fromEntries(Object.entries(data || {}).filter(function (e) { return e[1] !== undefined; }));
    const tasks = loadTasks();
    const i = data.id ? tasks.findIndex(t => String(t.id) === String(data.id)) : -1;
    const merged = i >= 0 ? Object.assign({}, tasks[i], data) : data; // часткове редагування не затирає поля
    const error = validateTaskData(merged);
    if (error) return { ok: false, task: null, error };
    // Перехід у «Виконано» заборонений, якщо дедлайн уже минув (вже здані роботи редагувати можна).
    const prev = i >= 0 ? tasks[i] : null;
    if (merged.status === STATUS.DONE && (!prev || prev.status !== STATUS.DONE) && isPastDeadline(merged.date)) {
      return { ok: false, task: null, error: { field: 'status', message: OVERDUE_MESSAGE } };
    }
    const task = createTask(merged);
    if (i >= 0) tasks[i] = Object.assign({}, tasks[i], task); else tasks.push(task);
    if (!saveTasks(tasks)) {
      return { ok: false, task: null, error: { field: 'storage', message: 'Не вдалося зберегти роботу. Перевірте сховище браузера.' } };
    }
    return { ok: true, task, error: null };
  }

  // Зворотна сумісність: повертає збережену роботу або null.
  function upsertTask(data) {
    const r = submitTask(data);
    return r.ok ? r.task : null;
  }

  function toggleStatus(id) {
    const tasks = loadTasks();
    const t = tasks.find(x => String(x.id) === String(id));
    if (!t) return null;
    if (t.status !== STATUS.DONE && isPastDeadline(t.date)) return null; // прострочену здати не можна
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
      const future = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
      const t = upsertTask({ name: ' Тест ', subject: 'Бази даних', date: future });
      check('створення', !!t && t.name === 'Тест' && typeof t.id === 'string');
      check('завантаження', loadTasks().length === 1);
      check('зміна статусу', toggleStatus(t.id).status === STATUS.DONE);
      check('редагування за id', upsertTask({ id: t.id, name: 'Нова назва' }).name === 'Нова назва' && loadTasks().length === 1);
      check('видалення', deleteTask(t.id) === true && loadTasks().length === 0);

      // Перевірка дат (Issue #8)
      ['2026-02-31', '2026-04-31', '2026-02-29', '2026-13-01', '2026-00-10', '2026-11-00', '31.02.2026', '2026-2-3', ''].forEach(function (d) {
        const r = submitTask({ name: 'Дата ' + d, date: d });
        check('відхилено дату «' + d + '»: ' + (r.error && r.error.message), !r.ok && r.error.field === 'date' && loadTasks().length === 0);
      });
      ['2028-02-29', '2026-02-28', '2026-04-30', '2026-12-31', '2000-02-29'].forEach(function (d) {
        const r = submitTask({ name: 'Дата ' + d, date: d });
        check('прийнято дату ' + d, r.ok && r.task.date === d);
      });
      check('1900-02-29 відхилено (не високосний)', !submitTask({ name: 'x', date: '1900-02-29' }).ok);
      check('2100-02-29 відхилено (не високосний)', !submitTask({ name: 'x', date: '2100-02-29' }).ok);
      const before = JSON.stringify(loadTasks());
      const good = loadTasks().find(x => x.date === '2026-12-31');
      const bad = submitTask({ id: good.id, date: '2026-02-30' });
      check('редагування на неіснуючу дату заборонено, запис не пошкоджено', !bad.ok && JSON.stringify(loadTasks()) === before);
      check('часткове редагування не затирає поля', submitTask({ id: good.id, name: 'Змінено' }).ok && loadTasks().find(x => x.id === good.id).date === '2026-12-31');
      const withScore = submitTask({ id: good.id, score: 5, maxScore: 10 });
      check('undefined у даних не затирає збережені бали', withScore.ok && submitTask({ id: good.id, score: undefined, maxScore: undefined, name: 'Ще раз' }).task.score === 5);

      // Прострочену роботу не можна здати
      const rDone = submitTask({ name: 'Стара', date: '2020-01-01', status: STATUS.DONE });
      check('нову прострочену роботу не можна створити як здану', !rDone.ok && rDone.error.field === 'status');
      const old = submitTask({ name: 'Стара', date: '2020-01-01' });
      check('прострочену роботу можна створити незданою', old.ok);
      check('toggleStatus для простроченої повертає null', toggleStatus(old.task.id) === null && loadTasks().find(x => x.id === old.task.id).status === STATUS.IN_PROGRESS);
      check('редагування на «Виконано» для простроченої заборонено', !submitTask({ id: old.task.id, status: STATUS.DONE }).ok);
    } finally {
      if (backup === null) localStorage.removeItem(STORAGE_KEY); else localStorage.setItem(STORAGE_KEY, backup);
    }
    console.log(results.join('\n'));
    return results;
  }

  global.WorkBackend = {
    STORAGE_KEY, STATUS, TYPES, PRIORITIES,
    createTask, submitTask, upsertTask, loadTasks, saveTasks, deleteTask,
    toggleStatus, validateName, validateDate, validateTaskData, normalizeTask, selfTest
  };
})(window);
