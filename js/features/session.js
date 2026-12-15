/* ЗдайВчасно — сесія користувача: вхід у застосунок, вихід, запуск. */

import { $, showToast } from '../core/dom.js';
import { WorkBackend } from '../core/globals.js';
import { state, reloadWorks } from '../core/state.js';
import { wipeLegacyStorage, clearLocalCache } from '../core/legacy-storage.js';
import * as cloud from '../cloud/index.js';
import { showProfile } from './profile-view.js';
import { setActiveNav, resetChip } from './navigation.js';
import { render } from './works-list.js';
import { showLogin } from './account-forms.js';

// Завантажує профіль і роботи поточного користувача з бази даних та показує застосунок.
export async function enterApp() {
  state.currentProfile = await cloud.fetchProfile();
  WorkBackend.saveTasks(await cloud.fetchTasks()); // кеш повністю замінюється даними з бази
  reloadWorks();

  state.currentNav = 'all';
  state.currentSubject = null;
  $('#search').value = '';
  resetChip('all');
  setActiveNav('all');
  showProfile(false);

  $('#profile-registration').hidden = true;
  $('#login-screen').hidden = true;
  $('#boot-screen').hidden = true;
  $('.app-shell').hidden = false;
  render();
}

export async function logout() {
  try { await cloud.signOut(); } catch (error) { /* локальну сесію все одно закриваємо */ }
  clearLocalCache();
  state.works = [];
  state.currentProfile = null;
  showProfile(false);
  $('.app-shell').hidden = true;
  showLogin();
}

export async function bootstrap() {
  wipeLegacyStorage();
  if (cloud.configError) {
    $('#boot-title').textContent = 'Немає зв’язку з Supabase';
    $('#boot-text').textContent = cloud.configError;
    return;
  }
  $('#demo-banner').hidden = cloud.mode !== 'local';
  try {
    if (await cloud.getSession()) await enterApp();
    else showLogin();
  } catch (error) {
    console.error(error);
    try { await cloud.signOut(); } catch (e) { /* ігноруємо */ }
    clearLocalCache();
    showLogin();
    showToast(error.message || 'Не вдалося завантажити дані');
  }
  $('#boot-screen').hidden = true;
}
