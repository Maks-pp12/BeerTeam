/* ЗдайВчасно — робота з базою даних (Supabase).
   Вхід: Telegram username + PIN. Під капотом Supabase Auth: username перетворюється
   на службовий email, PIN — це пароль (Supabase зберігає лише хеш). */

const cfg = window.ZDAI_CONFIG || {};
const placeholder = /YOUR-/i.test(String(cfg.SUPABASE_URL)) || /YOUR-/i.test(String(cfg.SUPABASE_ANON_KEY));

const hasConfig = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !placeholder);
const hasLibrary = Boolean(window.supabase && typeof window.supabase.createClient === 'function');

// true — працюємо з Supabase; false — локальний (демо) режим, дані лише в цьому браузері.
export const isConfigured = hasConfig && hasLibrary;
export const mode = isConfigured ? 'supabase' : 'local';
// Налаштування заповнено, а бібліотека Supabase не завантажилась (немає інтернету / заблоковано CDN).
export const configError = hasConfig && !hasLibrary
  ? 'Не вдалося завантажити бібліотеку Supabase. Перевірте інтернет-з’єднання та оновіть сторінку.'
  : '';
const local = !isConfigured && !configError;

// Лишаємо тільки https://<код>.supabase.co: зайві частини (наприклад, /rest/v1/) зламали б запити.
function cleanUrl(value) {
  try { return new URL(String(value).trim()).origin; } catch (error) { return String(value).trim(); }
}

const client = isConfigured
  ? window.supabase.createClient(cleanUrl(cfg.SUPABASE_URL), String(cfg.SUPABASE_ANON_KEY).trim())
  : null;

const EMAIL_DOMAIN = 'tg.zdaivchasno.app';
const toEmail = telegram => `${String(telegram).replace(/^@/, '').trim().toLowerCase()}@${EMAIL_DOMAIN}`;

function fail(error, fallback) {
  const text = String(error?.message || '');
  if (/already registered|already been registered/i.test(text)) return new Error('Користувач з таким Telegram уже існує. Увійдіть.');
  if (/invalid login credentials/i.test(text)) return new Error('Невірний Telegram username або PIN.');
  if (/at least \d+ characters/i.test(text)) return new Error('PIN має містити щонайменше 6 символів.');
  if (/does not exist|could not find the table|schema cache|PGRST20\d/i.test(text)) return new Error('У базі немає потрібних таблиць. Виконайте supabase.sql у Supabase → SQL Editor.');
  if (/row-level security|permission denied/i.test(text)) return new Error(`Немає прав доступу до таблиці. Виконайте supabase.sql повністю (правила RLS і GRANT). Деталі: ${text}`);
  if (/rate limit|too many/i.test(text)) return new Error('Забагато спроб. Спробуйте за кілька хвилин.');
  if (/failed to fetch|network/i.test(text)) return new Error('Немає зв’язку з базою даних.');
  return new Error(fallback || text || 'Помилка бази даних.');
}

async function userId() {
  const { data } = await client.auth.getSession();
  const id = data?.session?.user?.id;
  if (!id) throw new Error('Потрібно увійти в акаунт.');
  return id;
}

/* ---------- Локальний (демо) режим ----------
   Працює без бази даних: акаунти та роботи лежать у localStorage цього браузера.
   Той самий інтерфейс, що й у Supabase-режимі, тож решта коду не відрізняється. */

const LOCAL_KEY = 'zday-local-db';

function readLocal() {
  try {
    const data = JSON.parse(localStorage.getItem(LOCAL_KEY));
    if (data && Array.isArray(data.users) && Array.isArray(data.tasks)) return data;
  } catch (error) { /* порожня база */ }
  return { users: [], tasks: [], session: null };
}

function writeLocal(data) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
}

function uuid() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

async function hashPin(pin, salt) {
  const text = `${salt}:${pin}`;
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let hash = 5381; // запасний варіант, якщо WebCrypto недоступний (не https/localhost)
  for (const ch of text) hash = ((hash << 5) + hash + ch.charCodeAt(0)) >>> 0;
  return 'x' + hash.toString(16);
}

const loginKey = telegram => String(telegram).replace(/^@/, '').trim().toLowerCase();

function currentLocalUser(data) {
  const user = data.users.find(item => item.id === data.session);
  if (!user) throw new Error('Потрібно увійти в акаунт.');
  return user;
}

const L = {
  async getSession() {
    const data = readLocal();
    const user = data.users.find(item => item.id === data.session);
    return user ? { user: { id: user.id } } : null;
  },
  async signUp({ firstName, lastName, telegram, pin }) {
    const data = readLocal();
    if (data.users.some(user => user.key === loginKey(telegram))) {
      throw new Error('Користувач з таким Telegram уже існує. Увійдіть.');
    }
    const salt = uuid();
    const user = { id: uuid(), key: loginKey(telegram), telegram, firstName, lastName, salt, pinHash: await hashPin(pin, salt) };
    data.users.push(user);
    data.session = user.id;
    writeLocal(data);
    return { user: { id: user.id } };
  },
  async signIn(telegram, pin) {
    const data = readLocal();
    const user = data.users.find(item => item.key === loginKey(telegram));
    if (!user || user.pinHash !== await hashPin(pin, user.salt)) throw new Error('Невірний Telegram username або PIN.');
    data.session = user.id;
    writeLocal(data);
    return { user: { id: user.id } };
  },
  async signOut() {
    const data = readLocal();
    data.session = null;
    writeLocal(data);
  },
  async fetchProfile() {
    const user = currentLocalUser(readLocal());
    return { firstName: user.firstName, lastName: user.lastName, telegram: user.telegram };
  },
  async updateProfile({ firstName, lastName }) {
    const data = readLocal();
    const user = currentLocalUser(data);
    user.firstName = firstName;
    user.lastName = lastName;
    writeLocal(data);
  },
  async fetchTasks() {
    const data = readLocal();
    const user = currentLocalUser(data);
    return data.tasks.filter(task => task.user_id === user.id).map(({ user_id, ...task }) => task);
  },
  async saveTask(task) {
    const data = readLocal();
    const user = currentLocalUser(data);
    const row = { ...task, user_id: user.id };
    const index = data.tasks.findIndex(item => item.id === task.id && item.user_id === user.id);
    if (index >= 0) data.tasks[index] = row; else data.tasks.push(row);
    writeLocal(data);
  },
  async removeTask(id) {
    const data = readLocal();
    const user = currentLocalUser(data);
    data.tasks = data.tasks.filter(task => !(task.id === id && task.user_id === user.id));
    writeLocal(data);
  },
  async isTelegramLinked() { return false; },
  async createLinkCode() { throw new Error('Telegram-бот доступний після підключення Supabase (див. README).'); },
  async unlinkTelegram() { /* нічого відключати */ }
};

/* ---------- Авторизація ---------- */

export async function getSession() {
  if (local) return L.getSession(...arguments);
  const { data, error } = await client.auth.getSession();
  if (error) throw fail(error);
  return data.session || null;
}

export async function signUp({ firstName, lastName, telegram, pin }) {
  if (local) return L.signUp(...arguments);
  const { data, error } = await client.auth.signUp({
    email: toEmail(telegram),
    password: pin,
    options: { data: { first_name: firstName, last_name: lastName, telegram } }
  });
  if (error) throw fail(error);
  if (!data.session) {
    throw new Error('У Supabase увімкнено підтвердження email. Вимкніть Authentication → Providers → Email → «Confirm email».');
  }
  return data.session;
}

export async function signIn(telegram, pin) {
  if (local) return L.signIn(...arguments);
  const { data, error } = await client.auth.signInWithPassword({ email: toEmail(telegram), password: pin });
  if (error) throw fail(error);
  return data.session;
}

export async function signOut() {
  if (local) return L.signOut(...arguments);
  const { error } = await client.auth.signOut();
  if (error) throw fail(error);
}

/* ---------- Профіль ---------- */

export async function fetchProfile() {
  if (local) return L.fetchProfile(...arguments);
  const { data: sessionData } = await client.auth.getSession();
  const user = sessionData?.session?.user;
  if (!user) throw new Error('Потрібно увійти в акаунт.');

  const { data, error } = await client.from('profiles').select('first_name,last_name,telegram').eq('id', user.id).maybeSingle();
  if (error) {
    console.error('profiles select:', error);
    throw fail(error, 'Не вдалося завантажити профіль.');
  }
  if (data) return { firstName: data.first_name, lastName: data.last_name, telegram: data.telegram };

  // Профілю немає (акаунт створено до налаштування бази) — відновлюємо з даних реєстрації.
  const meta = user.user_metadata || {};
  const login = String(user.email || '').split('@')[0];
  const row = {
    id: user.id,
    first_name: meta.first_name || login || 'Користувач',
    last_name: meta.last_name || '-',
    telegram: meta.telegram || `@${login}`
  };
  const { error: insertError } = await client.from('profiles').insert(row);
  if (insertError) {
    console.error('profiles insert:', insertError);
    throw fail(insertError, 'Не вдалося створити профіль.');
  }
  return { firstName: row.first_name, lastName: row.last_name, telegram: row.telegram };
}

export async function updateProfile({ firstName, lastName }) {
  if (local) return L.updateProfile(...arguments);
  const id = await userId();
  const { error } = await client.from('profiles').update({ first_name: firstName, last_name: lastName }).eq('id', id);
  if (error) throw fail(error, 'Не вдалося оновити профіль.');
}

/* ---------- Роботи ---------- */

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
  notes: row.notes,
  remind: row.remind_days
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
  notes: task.notes || '',
  remind_days: task.remind ?? null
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

/* ---------- Telegram-бот ---------- */

export async function isTelegramLinked() {
  if (local) return L.isTelegramLinked(...arguments);
  const { data, error } = await client.from('telegram_links').select('chat_id').eq('user_id', await userId());
  if (error) throw fail(error, 'Не вдалося перевірити підключення бота.');
  return Boolean(data && data.length && data[0].chat_id !== null && data[0].chat_id !== undefined);
}

// Одноразовий код (діє 15 хв) для посилання t.me/<бот>?start=<код>
export async function createLinkCode() {
  if (local) return L.createLinkCode(...arguments);
  const { data, error } = await client.rpc('create_link_code');
  if (error) throw fail(error, 'Не вдалося створити код підключення.');
  return data;
}

export async function unlinkTelegram() {
  if (local) return L.unlinkTelegram(...arguments);
  const { error } = await client.rpc('unlink_telegram');
  if (error) throw fail(error, 'Не вдалося відключити бота.');
}

/* ---------- Живе оновлення (Supabase Realtime) ----------
   Коли бот здає роботу чи підключається — сайт отримує подію і перезавантажує дані. */

let channel = null;

export function subscribeChanges({ onTasks, onLink }) {
  unsubscribeChanges();
  if (!client || typeof client.channel !== 'function') return;
  channel = client
    .channel('zdai-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => onTasks && onTasks())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'telegram_links' }, () => onLink && onLink())
    .subscribe();
}

export function unsubscribeChanges() {
  if (channel && client) {
    try { client.removeChannel(channel); } catch (error) { /* ігноруємо */ }
  }
  channel = null;
}

export const botUsername = () => {
  const name = String(cfg.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '');
  return name && !/YOUR/i.test(name) ? name : '';
};