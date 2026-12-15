/* ЗдайВчасно — відображення дат і дедлайнів у інтерфейсі. */

import { DS } from './globals.js';

export const dateText = (value) => {
  if (DS.toDayNumber(value) === null) return '—';
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short' }).format(date).replace('.', '');
};

export function pluralDays(days) {
  const mod10 = days % 10;
  const mod100 = days % 100;
  if (mod10 === 1 && mod100 !== 11) return `${days} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${days} дні`;
  return `${days} днів`;
}

export function getWorkDeadlineInfo(work) {
  const status = DS.getDeadlineStatus(work);
  const days = DS.daysUntil(work);
  if (status === 'done') return { className: 'status-done', label: 'Здано' };
  if (status === 'nodate') return { className: 'status-future', label: 'Без дати' };
  if (status === 'overdue') return { className: 'status-late', label: `Прострочено на ${pluralDays(Math.abs(days))}` };
  if (days === 0) return { className: 'status-soon', label: 'Сьогодні' };
  if (days === 1) return { className: 'status-soon', label: 'Завтра' };
  if (days === 2) return { className: 'status-soon', label: 'Післязавтра' };
  return { className: 'status-future', label: `Через ${pluralDays(days)}` };
}
