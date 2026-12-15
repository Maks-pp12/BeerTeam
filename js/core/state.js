/* ЗдайВчасно — спільний стан інтерфейсу.
   Один об’єкт, який імпортують усі модулі (ES-модулі не дозволяють змінювати чужі `let`). */

import { WorkBackend, STATUS } from './globals.js';

export const state = {
  works: [],                      // роботи поточного користувача (кеш з WorkBackend)
  currentProfile: null,           // { firstName, lastName, telegram }
  currentNav: 'all',              // розділ меню: all | today | week | overdue | done
  currentChip: 'all',             // фільтр над таблицею
  currentSubject: null,           // відкритий предмет із бічної панелі
  selectedType: 'Лабораторна',    // значення сегментованих кнопок у формі роботи
  selectedPriority: 'Середній',
  selectedStatus: STATUS.IN_PROGRESS,
  pendingDeleteId: null           // робота, яку збираються видалити
};

export const reloadWorks = () => { state.works = WorkBackend.loadTasks(); };
