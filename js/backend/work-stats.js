/* Підключається звичайним <script> після work-backend.js: створює window.WorkStats. */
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
  if (!DS) throw new Error('work-stats.js потребує deadline-sorting.js (підключіть його раніше)');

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
