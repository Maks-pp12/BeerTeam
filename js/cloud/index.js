/* ЗдайВчасно — єдина точка входу до роботи з базою даних.
   Решта коду імпортує: import * as cloud from './cloud/index.js'. */

export { isConfigured, mode, configError } from './client.js';
export { getSession, signUp, signIn, signOut } from './auth.js';
export { fetchProfile, updateProfile } from './profile.js';
export { fetchTasks, saveTask, removeTask } from './tasks.js';
