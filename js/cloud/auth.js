/* ЗдайВчасно — авторизація (реєстрація, вхід, вихід, поточна сесія). */

import { client, local, fail, toEmail, createAccountKey, getStoredAccountKey, storeAccountKey } from './client.js';
import { L } from './local-store.js';

export async function getSession() {
  if (local) return L.getSession(...arguments);
  const { data, error } = await client.auth.getSession();
  if (error) throw fail(error);
  return data.session || null;
}

export async function signUp({ firstName, lastName, pin }) {
  if (local) return L.signUp(...arguments);
  const accountKey = createAccountKey();
  const telegram = `@${accountKey}`;
  const { data, error } = await client.auth.signUp({
    email: toEmail(accountKey),
    password: pin,
    options: { data: { first_name: firstName, last_name: lastName, telegram } }
  });
  if (error) throw fail(error);
  if (!data.session) {
    throw new Error('У Supabase увімкнено підтвердження email. Вимкніть Authentication → Providers → Email → «Confirm email».');
  }
  storeAccountKey(accountKey);
  return data.session;
}

export async function signIn(pin) {
  if (local) return L.signIn(...arguments);
  const accountKey = getStoredAccountKey();
  if (!accountKey) throw new Error('На цьому пристрої немає збереженого акаунта. Створіть новий профіль.');
  const { data, error } = await client.auth.signInWithPassword({ email: toEmail(accountKey), password: pin });
  if (error) throw fail(error);
  return data.session;
}

export async function signOut() {
  if (local) return L.signOut(...arguments);
  const { data } = await client.auth.getSession();
  const email = data?.session?.user?.email;
  if (email) storeAccountKey(email.split('@')[0]);
  const { error } = await client.auth.signOut();
  if (error) throw fail(error);
}
