/* =====================================================================
   ЗдайВчасно — бекенд (один файл). Підключати перед app.js:
   <script src="backend.js"></script>
   Містить три частини:
   1) DeadlineSorting — статуси дедлайнів і сортування (Issue #5)
   2) WorkBackend     — localStorage, створення/редагування/видалення, перевірка дат (Issue #8)
   3) WorkStats       — єдині фільтри та лічильники (Issue #7)
   ===================================================================== */

/* ---------- 1) DeadlineSorting ---------- */
/* ЗдайВчасно — статуси дедлайнів і сортування (Issue #5).
   Працює з роботами у форматі backend.js: date = "YYYY-MM-DD", time = "HH:MM", status = "В процесі" | "Виконано". */
(function (global) {
  'use strict';

  const DONE = 'Виконано';
  const PRIORITY_RANK = { 'Високий': 0, 'Середній': 1, 'Низький': 2 };
  // Порядок груп: прострочено → сьогодні → далі → без дати → виконані
  const GROUP_RANK = { overdue: 0, today: 1, upcoming: 2, nodate: 3, done: 4 };

  let testToday = null; // "YYYY-MM-DD" або null

  /* ---------- Дати ---------- */

  // "YYYY-MM-DD" -> кількість діб від 1970-01-01 (UTC, без впливу часових поясів і літнього часу).
  // Повертає null для неіснуючих дат (наприклад 2026-02-30).
  function toDayNumber(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    const ms = Date.UTC(y, mo - 1, d);
    const check = new Date(ms);
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
    return Math.round(ms / 86400000);
  }

  function timeToMinutes(t) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ''));
    return m ? (+m[1]) * 60 + (+m[2]) : 23 * 60 + 59; // за замовчуванням 23:59, як у формі
  }

  function localIsoDate(d) {
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* ---------- Поточна дата (з можливістю підміни) ---------- */

  // Пріоритет: setTestDate() → ?today=YYYY-MM-DD в URL → справжня локальна дата.
  function getToday() {
    if (testToday) return testToday;
    try {
      const q = new URLSearchParams(global.location && global.location.search).get('today');
      if (q && toDayNumber(q) !== null) return q;
    } catch (e) { /* ігноруємо */ }
    return localIsoDate(new Date());
  }

  function setTestDate(iso) {
    if (toDayNumber(iso) === null) throw new Error('Невірна дата, потрібен формат YYYY-MM-DD: ' + iso);
    testToday = iso;
    return testToday;
  }

  function clearTestDate() { testToday = null; }

  /* ---------- Статус дедлайну ---------- */

  // 'overdue' | 'today' | 'upcoming' | 'nodate' | 'done'
  function getDeadlineStatus(task, today) {
    if (task && task.status === DONE) return 'done';
    const day = toDayNumber(task && task.date);
    if (day === null) return 'nodate';
    const now = toDayNumber(today || getToday());
    if (day < now) return 'overdue';
    if (day === now) return 'today';
    return 'upcoming';
  }

  // Кількість діб до дедлайну (від’ємне — прострочено). null, якщо дати немає.
  function daysUntil(task, today) {
    const day = toDayNumber(task && task.date);
    return day === null ? null : day - toDayNumber(today || getToday());
  }

  function countByDeadlineStatus(tasks, today) {
    const r = { overdue: 0, today: 0, upcoming: 0, nodate: 0, done: 0 };
    (tasks || []).forEach(t => { r[getDeadlineStatus(t, today)]++; });
    return r;
  }

  /* ---------- Сортування ---------- */

  function byDeadline(today, dir) {
    return function (a, b) {
      const ga = GROUP_RANK[getDeadlineStatus(a, today)];
      const gb = GROUP_RANK[getDeadlineStatus(b, today)];
      if (ga !== gb) return (ga - gb) * dir;
      const da = toDayNumber(a.date), db = toDayNumber(b.date);
      if (da !== db) return da === null ? 1 : db === null ? -1 : (da - db) * dir;
      const ta = timeToMinutes(a.time), tb = timeToMinutes(b.time);
      return (ta - tb) * dir;
    };
  }

  /* Повертає НОВИЙ масив, нічого не фільтрує (однакові дедлайни не зникають).
     mode: 'date' (Дедлайн ↑) | 'date-desc' (Дедлайн ↓) | 'priority' | 'name'
     Виконані роботи завжди в кінці списку. Рівні елементи зберігають початковий порядок. */
  function sortTasks(tasks, mode, today) {
    const now = today || getToday();
    const indexed = (tasks || []).map((t, i) => ({ t, i }));
    const dir = mode === 'date-desc' ? -1 : 1;
    let cmp;

    if (mode === 'priority') {
      const dl = byDeadline(now, 1);
      cmp = (a, b) => {
        const da = a.status === DONE, db = b.status === DONE;
        if (da !== db) return da ? 1 : -1;
        const pa = PRIORITY_RANK[a.priority] ?? 1, pb = PRIORITY_RANK[b.priority] ?? 1;
        return pa - pb || dl(a, b);
      };
    } else if (mode === 'name') {
      cmp = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'uk');
    } else {
      const dl = byDeadline(now, dir);
      cmp = (a, b) => {
        // виконані завжди внизу, незалежно від напрямку
        const da = a.status === DONE, db = b.status === DONE;
        if (da !== db) return da ? 1 : -1;
        return dl(a, b);
      };
    }
    return indexed.sort((x, y) => cmp(x.t, y.t) || x.i - y.i).map(x => x.t);
  }

  /* ---------- Самоперевірка: DeadlineSorting.selfTest() ---------- */
  function selfTest() {
    const out = [];
    const check = (name, ok) => out.push((ok ? '✔ ' : '✘ ') + name);
    const mk = (id, date, extra) => Object.assign({ id, name: id, date, time: '23:59', status: 'В процесі', priority: 'Середній' }, extra || {});
    const ids = list => list.map(t => t.id).join(',');

    // 1. Приклад з вимог: поточна дата 03.11
    let list = [mk('d04', '2026-11-04'), mk('d02', '2026-11-02'), mk('d03', '2026-11-03')];
    check('03.11: 02.11 → 03.11 → 04.11', ids(sortTasks(list, 'date', '2026-11-03')) === 'd02,d03,d04');
    check('статуси: overdue/today/upcoming',
      ['2026-11-02', '2026-11-03', '2026-11-04'].map(d => getDeadlineStatus(mk('x', d), '2026-11-03')).join() === 'overdue,today,upcoming');

    // 2. Однакові дедлайни не зникають і зберігають порядок
    list = [mk('a', '2026-11-05'), mk('b', '2026-11-05'), mk('c', '2026-11-05')];
    const s = sortTasks(list, 'date', '2026-11-03');
    check('однакові дедлайни: усі 3 на місці, порядок збережено', s.length === 3 && ids(s) === 'a,b,c');
    check('однаковий дедлайн і зворотний напрямок: усі 3 на місці', sortTasks(list, 'date-desc', '2026-11-03').length === 3);

    // 3. Кінець місяця
    list = [mk('dec1', '2026-12-01'), mk('nov30', '2026-11-30')];
    check('30.11 → 01.12', ids(sortTasks(list, 'date', '2026-11-29')) === 'nov30,dec1');
    check('високосний рік: 28.02 → 29.02 → 01.03 (2028)',
      ids(sortTasks([mk('m1', '2028-03-01'), mk('f29', '2028-02-29'), mk('f28', '2028-02-28')], 'date', '2028-02-01')) === 'f28,f29,m1');
    check('неіснуюча дата 30.02 → nodate', getDeadlineStatus(mk('x', '2026-02-30'), '2026-02-01') === 'nodate');

    // 4. Перехід через рік
    list = [mk('jan', '2027-01-01'), mk('dec', '2026-12-31')];
    check('31.12.2026 → 01.01.2027', ids(sortTasks(list, 'date', '2026-12-30')) === 'dec,jan');
    check('сьогодні 31.12.2026: 31.12 = today, 01.01 = upcoming',
      getDeadlineStatus(mk('x', '2026-12-31'), '2026-12-31') === 'today' && getDeadlineStatus(mk('y', '2027-01-01'), '2026-12-31') === 'upcoming');
    check('сьогодні 01.01.2027: 31.12.2026 = overdue', getDeadlineStatus(mk('x', '2026-12-31'), '2027-01-01') === 'overdue');

    // 5. Групи: прострочено → сьогодні → далі, виконані в кінці
    list = [mk('up', '2026-11-10'), mk('done', '2026-11-01', { status: 'Виконано' }), mk('od', '2026-10-20'), mk('td', '2026-11-03')];
    check('групи ↑: прострочено → сьогодні → далі → виконані', ids(sortTasks(list, 'date', '2026-11-03')) === 'od,td,up,done');

    // 6. Зворотний напрямок
    check('групи ↓: далі → сьогодні → прострочено → виконані', ids(sortTasks(list, 'date-desc', '2026-11-03')) === 'up,td,od,done');
    list = [mk('a', '2026-11-04'), mk('b', '2026-11-09'), mk('c', '2026-11-06')];
    check('↓ всередині групи: від найдальшого', ids(sortTasks(list, 'date-desc', '2026-11-03')) === 'b,c,a');

    // 7. Час у межах одного дня
    list = [mk('late', '2026-11-05', { time: '23:59' }), mk('early', '2026-11-05', { time: '09:00' })];
    check('той самий день: за часом', ids(sortTasks(list, 'date', '2026-11-03')) === 'early,late');

    // 8. Підміна поточної дати
    setTestDate('2026-11-03');
    check('setTestDate працює', getToday() === '2026-11-03');
    clearTestDate();
    check('clearTestDate повертає реальну дату', getToday() === localIsoDate(new Date()));

    // 9. Вхідний масив не змінюється
    const src = [mk('b', '2026-11-05'), mk('a', '2026-11-01')];
    const before = ids(src);
    sortTasks(src, 'date', '2026-11-03');
    check('вхідний масив не мутується', ids(src) === before);

    console.log(out.join('\n'));
    return out.every(l => l.startsWith('✔'));
  }

  const api = {
    getToday, setTestDate, clearTestDate,
    getDeadlineStatus, daysUntil, countByDeadlineStatus,
    sortTasks, toDayNumber, selfTest
  };
  global.DeadlineSorting = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* ---------- 2) WorkBackend ---------- */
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

  // Нагадування: кількість днів до дедлайну (0–30) або null — «не нагадувати».
  function toRemindOrNull(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= 30 ? n : null;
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
      notes: raw.notes ?? raw.note ?? '',
      remind: toRemindOrNull(raw.remind ?? raw.remind_days)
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
      notes: data.notes,
      remind: data.remind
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

/* ---------- 3) WorkStats ---------- */
/* ЗдайВчасно — єдині правила відбору робіт, лічильники та статистика (Issue #7).
   Залежить від частини 1 (DeadlineSorting) цього ж файлу.

   Головна ідея: і список, і лічильники використовують ОДНУ функцію applyFilters().
   Лічильник = applyFilters(...).length, тому розбіжності неможливі.

   Правила:
   - «Виконані»      : status === "Виконано"
   - «Прострочені»   : не виконано і дедлайн раніше за сьогодні
   - «Сьогодні»      : не виконано і дедлайн = сьогодні
   - «Цього тижня»   : не виконано і дедлайн у межах тижня (див. WEEK_MODE)
   - «Не виконані»   : не виконано (включно з простроченими)
   - Картка «В процесі»: не виконано і НЕ прострочено, тому Усього = В процесі + Виконано + Прострочено
   - Лічильник предмета: усі роботи цього предмета (будь-який статус)
*/
(function (global) {
  'use strict';

  const DS = global.DeadlineSorting;
  if (!DS) throw new Error('stats.js потребує deadline-sorting.js');

  const DONE = 'Виконано';

  // 'calendar' — календарний тиждень понеділок–неділя, що містить сьогодні (за замовчуванням)
  // 'rolling'  — 7 днів: від сьогодні до сьогодні+6
  let WEEK_MODE = 'calendar';
  function setWeekMode(mode) {
    if (mode !== 'calendar' && mode !== 'rolling') throw new Error('Невідомий режим тижня: ' + mode);
    WEEK_MODE = mode;
  }

  function dayToIso(day) { return new Date(day * 86400000).toISOString().slice(0, 10); }

  // Межі тижня у вигляді діб та ISO-рядків. 1970-01-01 — четвер, тому пн = (day + 3) % 7 === 0.
  function getWeekRange(today) {
    const t = DS.toDayNumber(today || DS.getToday());
    const start = WEEK_MODE === 'rolling' ? t : t - ((t + 3) % 7 + 7) % 7;
    const end = start + 6;
    return { startDay: start, endDay: end, start: dayToIso(start), end: dayToIso(end) };
  }

  /* ---------- Предикати (єдине джерело правил) ---------- */

  const isDone = t => t.status === DONE;
  const isActive = t => !isDone(t);
  const isOverdue = (t, today) => DS.getDeadlineStatus(t, today) === 'overdue';
  const isToday = (t, today) => DS.getDeadlineStatus(t, today) === 'today';
  function isThisWeek(t, today) {
    if (isDone(t)) return false;
    const d = DS.toDayNumber(t.date);
    if (d === null) return false;
    const w = getWeekRange(today);
    return d >= w.startDay && d <= w.endDay;
  }

  const NAV = {
    all: () => true,
    today: isToday,
    week: isThisWeek,
    overdue: isOverdue,
    done: isDone
  };

  const CHIPS = {
    all: () => true,
    active: isActive,        // «Не виконані»
    done: isDone,            // «Виконані»
    'Лабораторна': t => t.type === 'Лабораторна',
    'Практична': t => t.type === 'Практична'
  };

  function matchesSearch(t, q) {
    if (!q) return true;
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return [t.name, t.subject, t.notes].some(v => String(v || '').toLowerCase().includes(s));
  }

  /* Єдина функція відбору. Використовуйте її і для списку, і (через getCounters) для лічильників.
     opts: { nav: 'all'|'today'|'week'|'overdue'|'done', subject: 'назва'|null,
             chip: 'all'|'active'|'done'|'Лабораторна'|'Практична', search: 'рядок', today: 'YYYY-MM-DD' } */
  function applyFilters(tasks, opts) {
    opts = opts || {};
    const today = opts.today || DS.getToday();
    const nav = NAV[opts.nav || 'all'];
    const chip = CHIPS[opts.chip || 'all'];
    if (!nav) throw new Error('Невідомий розділ: ' + opts.nav);
    if (!chip) throw new Error('Невідомий фільтр: ' + opts.chip);
    return (tasks || []).filter(t =>
      nav(t, today) &&
      chip(t, today) &&
      (!opts.subject || t.subject === opts.subject) &&
      matchesSearch(t, opts.search)
    );
  }

  /* ---------- Лічильники ---------- */

  function getCounters(tasks, today) {
    const now = today || DS.getToday();
    const count = o => applyFilters(tasks, Object.assign({ today: now }, o)).length;

    const total = count({});
    const done = count({ nav: 'done' });
    const overdue = count({ nav: 'overdue' });
    const subjects = {};
    (tasks || []).forEach(t => {
      if (t.subject && !(t.subject in subjects)) subjects[t.subject] = count({ subject: t.subject });
    });

    return {
      today: now,
      week: getWeekRange(now),
      nav: {
        all: total,
        today: count({ nav: 'today' }),
        week: count({ nav: 'week' }),
        overdue,
        done
      },
      stats: {
        total,
        inProgress: total - done - overdue, // не виконано і не прострочено
        done,
        overdue
      },
      active: count({ chip: 'active' }),     // «Не виконані» = inProgress + overdue
      subjects
    };
  }

  /* ---------- Оновлення DOM ---------- */

  function setText(id, value) {
    const el = global.document && global.document.getElementById(id);
    if (el) el.textContent = String(value);
  }

  // Записує лічильники в index.html: nav-*, stat-*, лічильники предметів.
  function renderCounters(tasks, today) {
    const c = getCounters(tasks, today);
    setText('nav-all', c.nav.all);
    setText('nav-today', c.nav.today);
    setText('nav-week', c.nav.week);
    setText('nav-overdue', c.nav.overdue);
    setText('nav-done', c.nav.done);
    setText('stat-total', c.stats.total);
    setText('stat-progress', c.stats.inProgress);
    setText('stat-done', c.stats.done);
    setText('stat-overdue', c.stats.overdue);
    if (global.document) {
      global.document.querySelectorAll('.subject[data-subject]').forEach(btn => {
        const b = btn.querySelector('b');
        if (b) b.textContent = String(c.subjects[btn.getAttribute('data-subject')] || 0);
      });
    }
    return c;
  }

  // Автоматичне оновлення: backend.js викликає подію 'works:changed' після кожного збереження
  // (додавання, редагування, зміна статусу, видалення).
  function autoRefresh(getTasks) {
    const load = getTasks || (() => global.WorkBackend.loadTasks());
    const run = () => renderCounters(load());
    global.addEventListener('works:changed', run);
    if (global.document && global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', run);
    } else {
      run();
    }
    return run;
  }

  /* ---------- Самоперевірка: WorkStats.selfTest() ---------- */
  function selfTest() {
    const out = [];
    const check = (name, ok) => out.push((ok ? '✔ ' : '✘ ') + name);
    const mk = (id, date, o) => Object.assign({ id, name: id, subject: 'Бази даних', type: 'Лабораторна', date, time: '23:59', status: 'В процесі' }, o || {});
    const T = '2026-11-03'; // вівторок; тиждень 02.11–08.11
    const prevMode = WEEK_MODE;
    setWeekMode('calendar');

    const data = [
      mk('a', '2026-11-01', { subject: 'Дискретна математика' }),         // прострочено, поза тижнем (нд)
      mk('b', '2026-11-02'),                                              // прострочено, у тижні (пн)
      mk('c', '2026-11-03', { subject: 'Дискретна математика' }),         // сьогодні
      mk('d', '2026-11-05', { subject: 'Операційні системи', type: 'Практична' }),
      mk('e', '2026-11-20', { subject: 'Вища математика' }),
      mk('f', '2026-11-04', { status: 'Виконано' }),                      // виконано
      mk('g', '2026-10-25', { subject: 'Вища математика', status: 'Виконано' }),
      mk('h', '2026-11-08'),                                              // остання доба тижня
      mk('i', '2026-11-09')                                               // перша доба наступного тижня
    ];
    let c = getCounters(data, T);
    check('тиждень 03.11.2026 = 02.11–08.11', c.week.start === '2026-11-02' && c.week.end === '2026-11-08');
    check('Усього = 9', c.nav.all === 9 && c.stats.total === 9);
    check('Виконано = 2', c.nav.done === 2 && c.stats.done === 2);
    check('Прострочено = 2', c.nav.overdue === 2 && c.stats.overdue === 2);
    check('В процесі = 5 (не виконано і не прострочено)', c.stats.inProgress === 5);
    check('Сьогодні = 1', c.nav.today === 1);
    check('Цього тижня = 4 (b, c, d, h; пн і нд включно)', c.nav.week === 4);
    check('Усього = В процесі + Виконано + Прострочено', c.stats.total === c.stats.inProgress + c.stats.done + c.stats.overdue);
    check('Не виконані = 7', c.active === 7);
    check('предмети: Дискретна 2, Бази даних 4, ОС 1, Вища 2', c.subjects['Дискретна математика'] === 2 && c.subjects['Бази даних'] === 4 && c.subjects['Операційні системи'] === 1 && c.subjects['Вища математика'] === 2);

    // лічильник === довжина списку для кожного розділу
    ['all', 'today', 'week', 'overdue', 'done'].forEach(n => {
      check('лічильник «' + n + '» = довжина списку',
        c.nav[n] === applyFilters(data, { nav: n, today: T }).length);
    });
    Object.keys(c.subjects).forEach(s => {
      check('лічильник предмета «' + s + '» = довжина списку', c.subjects[s] === applyFilters(data, { subject: s, today: T }).length);
    });

    // оновлення після змін
    const changed = data.map(t => t.id === 'c' ? Object.assign({}, t, { status: 'Виконано' }) : t);
    let c2 = getCounters(changed, T);
    check('після зміни статусу: сьогодні 0, виконано 3, тиждень 3', c2.nav.today === 0 && c2.nav.done === 3 && c2.nav.week === 3);
    c2 = getCounters(data.concat(mk('j', '2026-11-04')), T);
    check('після додавання: усього 10, тиждень 5', c2.nav.all === 10 && c2.nav.week === 5);
    c2 = getCounters(data.map(t => t.id === 'e' ? Object.assign({}, t, { date: '2026-11-06' }) : t), T);
    check('після редагування дати: тиждень 5', c2.nav.week === 5);

    // перехід року
    const ny = [mk('x', '2027-01-03'), mk('y', '2027-01-04'), mk('z', '2026-12-28')];
    const cy = getCounters(ny, '2026-12-31');
    check('тиждень 31.12.2026 = 28.12–03.01.2027; у тижні x і z', cy.week.end === '2027-01-03' && cy.nav.week === 2);

    // режим rolling
    setWeekMode('rolling');
    check('rolling: 03.11–09.11, у тижні 4 роботи (c, d, h, i)', getWeekRange(T).end === '2026-11-09' && getCounters(data, T).nav.week === 4);
    setWeekMode(prevMode);

    // комбінація фільтрів та пошук
    check('тип + предмет + пошук', applyFilters(data, { chip: 'Практична', subject: 'Операційні системи', search: 'D', today: T }).length === 1);
    check('«Не виконані» не містить виконаних', applyFilters(data, { chip: 'active', today: T }).every(t => t.status !== 'Виконано'));

    console.log(out.join('\n'));
    return out.every(l => l.startsWith('✔'));
  }

  const api = {
    setWeekMode, getWeekRange,
    isDone, isActive, isOverdue, isToday, isThisWeek,
    applyFilters, getCounters, renderCounters, autoRefresh, selfTest
  };
  global.WorkStats = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);