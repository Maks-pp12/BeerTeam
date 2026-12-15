/* ЗдайВчасно — підключення до Supabase та спільні допоміжні функції.
   Під капотом Supabase Auth: прихований ключ акаунта перетворюється на службовий
   email, PIN — це пароль (Supabase зберігає лише хеш). */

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
export const local = !isConfigured && !configError;

// Лишаємо тільки https://<код>.supabase.co: зайві частини (наприклад, /rest/v1/) зламали б запити.
function cleanUrl(value) {
  try { return new URL(String(value).trim()).origin; } catch (error) { return String(value).trim(); }
}

export const client = isConfigured
  ? window.supabase.createClient(cleanUrl(cfg.SUPABASE_URL), String(cfg.SUPABASE_ANON_KEY).trim())
  : null;

const EMAIL_DOMAIN = 'tg.zdaivchasno.app';
export const toEmail = accountKey => `${String(accountKey).trim().toLowerCase()}@${EMAIL_DOMAIN}`;

const ACCOUNT_KEY_STORAGE = 'zday-account-key';

export function createAccountKey() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

export function getStoredAccountKey() {
  return localStorage.getItem(ACCOUNT_KEY_STORAGE) || '';
}

export function storeAccountKey(accountKey) {
  localStorage.setItem(ACCOUNT_KEY_STORAGE, accountKey);
}

// Перетворює технічні помилки Supabase на зрозумілі повідомлення українською.
export function fail(error, fallback) {
  const text = String(error?.message || '');
  if (/already registered|already been registered/i.test(text)) return new Error('Такий акаунт уже існує. Увійдіть.');
  if (/invalid login credentials/i.test(text)) return new Error('Невірний PIN.');
  if (/at least \d+ characters/i.test(text)) return new Error('PIN має містити щонайменше 6 символів.');
  if (/does not exist|could not find the table|schema cache|PGRST20\d/i.test(text)) return new Error('У базі немає потрібних таблиць. Виконайте supabase.sql у Supabase → SQL Editor.');
  if (/row-level security|permission denied/i.test(text)) return new Error(`Немає прав доступу до таблиці. Виконайте supabase.sql повністю (правила RLS і GRANT). Деталі: ${text}`);
  if (/rate limit|too many/i.test(text)) return new Error('Забагато спроб. Спробуйте за кілька хвилин.');
  if (/failed to fetch|network/i.test(text)) return new Error('Немає зв’язку з базою даних.');
  return new Error(fallback || text || 'Помилка бази даних.');
}

export async function userId() {
  const { data } = await client.auth.getSession();
  const id = data?.session?.user?.id;
  if (!id) throw new Error('Потрібно увійти в акаунт.');
  return id;
}
