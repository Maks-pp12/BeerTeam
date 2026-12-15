/* ЗдайВчасно — очищення старих локальних даних і кешу. */

import { WorkBackend } from './globals.js';

// Старі локальні дані (до переходу на базу даних) очищаються один раз.
const LEGACY_STORAGE_KEYS = ['zday-vchasno-tasks', 'zday-vchasno-profile', 'workTrackerWorksV3', 'workTrackerWorksV2', 'workTrackerWorks', 'tasks'];
const DATA_VERSION_KEY = 'zday-data-version';
const DATA_VERSION = '2';

export function wipeLegacyStorage() {
  try {
    if (localStorage.getItem(DATA_VERSION_KEY) === DATA_VERSION) return;
    LEGACY_STORAGE_KEYS.forEach(key => localStorage.removeItem(key));
    localStorage.setItem(DATA_VERSION_KEY, DATA_VERSION);
  } catch (error) { /* сховище недоступне — не критично */ }
}

// localStorage — лише кеш поточного користувача; джерело правди — база даних.
export function clearLocalCache() {
  try { localStorage.removeItem(WorkBackend.STORAGE_KEY); } catch (error) { /* ігноруємо */ }
}
