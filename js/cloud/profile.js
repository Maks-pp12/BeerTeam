/* ЗдайВчасно — профіль користувача (ім'я, прізвище, Telegram username). */

import { client, local, fail, userId } from './client.js';
import { L } from './local-store.js';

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
