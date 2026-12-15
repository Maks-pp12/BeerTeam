/* ЗдайВчасно — доступ до логіки з js/backend/*.js.
   Ці файли підключаються звичайними <script> ПЕРЕД модулем main.js (див. index.html)
   і створюють глобальні WorkBackend, DeadlineSorting та WorkStats. */

const { WorkBackend, DeadlineSorting, WorkStats } = window;
if (!WorkBackend || !DeadlineSorting || !WorkStats) {
  throw new Error('js/backend/*.js не завантажено: перевірте підключення у index.html');
}

export { WorkBackend, DeadlineSorting as DS, WorkStats };
export const STATUS = WorkBackend.STATUS;
