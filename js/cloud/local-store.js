/* ЗдайВчасно — локальний (демо) режим.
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

import { createAccountKey, getStoredAccountKey, storeAccountKey } from './client.js';

function currentLocalUser(data) {
  const user = data.users.find(item => item.id === data.session);
  if (!user) throw new Error('Потрібно увійти в акаунт.');
  return user;
}

export const L = {
  async getSession() {
    const data = readLocal();
    const user = data.users.find(item => item.id === data.session);
    return user ? { user: { id: user.id } } : null;
  },
  async signUp({ firstName, lastName, pin }) {
    const data = readLocal();
    const accountKey = createAccountKey();
    const salt = uuid();
    const user = { id: uuid(), key: accountKey, telegram: `@${accountKey}`, firstName, lastName, salt, pinHash: await hashPin(pin, salt) };
    data.users.push(user);
    data.session = user.id;
    writeLocal(data);
    storeAccountKey(accountKey);
    return { user: { id: user.id } };
  },
  async signIn(pin) {
    const data = readLocal();
    let accountKey = getStoredAccountKey();
    let user = data.users.find(item => item.key === accountKey);
    if (!user && data.users.length === 1) {
      user = data.users[0];
      accountKey = user.key;
      storeAccountKey(accountKey);
    }
    if (!user || user.pinHash !== await hashPin(pin, user.salt)) throw new Error('Невірний PIN.');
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
  }
};
