// Фрагмент для tasks.js
const STORAGE_KEY = 'tasks'; // замініть на ключ проєкту

function saveTasks(tasks) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}

// Демонстраційні дані записуються лише тоді, коли ключа ще немає.
// Збережений порожній масив "[]" залишається порожнім.
function loadTasks(demoTasks = []) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      const initial = demoTasks.map((t) => ({ ...t }));
      saveTasks(initial);
      return initial;
    }
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

// Повертає актуальний масив. Якщо ID не знайдено або збереження
// не вдалося, масив залишається без змін.
function deleteTask(taskId) {
  const tasks = loadTasks();
  if (taskId === null || taskId === undefined || taskId === '') return tasks;

  // 5 і "5" вважаються тим самим ID
  const updated = tasks.filter((t) => String(t.id) !== String(taskId));
  if (updated.length === tasks.length) return tasks;

  return saveTasks(updated) ? updated : tasks;
}
