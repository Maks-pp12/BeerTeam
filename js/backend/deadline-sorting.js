/* Підключається звичайним <script> першим (див. index.html): створює window.DeadlineSorting. */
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
