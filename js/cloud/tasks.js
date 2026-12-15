/* ЗдайВчасно — роботи (завдання) користувача в базі даних. */

import { client, local, fail, userId } from './client.js';
import { L } from './local-store.js';

const fromRow = row => ({
  id: row.id,
  name: row.name,
  subject: row.subject,
  type: row.type,
  date: row.due_date,
  time: String(row.due_time || '23:59').slice(0, 5),
  status: row.status,
  priority: row.priority,
  score: row.score,
  maxScore: row.max_score,
  notes: row.notes
});

const toRow = (task, user) => ({
  id: task.id,
  user_id: user,
  name: task.name,
  subject: task.subject || '',
  type: task.type,
  due_date: task.date,
  due_time: task.time || '23:59',
  status: task.status,
  priority: task.priority,
  score: task.score ?? null,
  max_score: task.maxScore ?? null,
  notes: task.notes || ''
});

export async function fetchTasks() {
  if (local) return L.fetchTasks(...arguments);
  const { data, error } = await client.from('tasks').select('*').order('created_at', { ascending: true });
  if (error) throw fail(error, 'Не вдалося завантажити роботи.');
  return (data || []).map(fromRow);
}

export async function saveTask(task) {
  if (local) return L.saveTask(...arguments);
  const { error } = await client.from('tasks').upsert(toRow(task, await userId()));
  if (error) throw fail(error, 'Не вдалося зберегти роботу.');
}

export async function removeTask(id) {
  if (local) return L.removeTask(...arguments);
  const { error } = await client.from('tasks').delete().eq('id', id);
  if (error) throw fail(error, 'Не вдалося видалити роботу.');
}
