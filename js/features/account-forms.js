/* ЗдайВчасно — форми входу та реєстрації/редагування профілю. */

import { $, $$, showToast } from '../core/dom.js';
import { state } from '../core/state.js';
import * as cloud from '../cloud/index.js';
import { renderProfileHeader } from './profile-view.js';
import { enterApp } from './session.js';

function validateProfile(editing = false) {
  const firstName = $('#profile-first-name').value.trim();
  const lastName = $('#profile-last-name').value.trim();
  const pin = $('#profile-pin').value;
  let valid = true;

  const inputs = {
    'first-name-error': '#profile-first-name',
    'last-name-error': '#profile-last-name',
    'pin-error': '#profile-pin'
  };
  const setError = (errorId, message) => {
    const input = $(inputs[errorId]);
    $(`#${errorId}`).textContent = message;
    input.classList.toggle('invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (message) valid = false;
  };

  setError('first-name-error', firstName ? '' : 'Введіть ім’я');
  setError('last-name-error', lastName ? '' : 'Введіть прізвище');

  if (editing) {
    setError('pin-error', '');
  } else {
    setError('pin-error', pin.length >= 6 ? '' : 'PIN має містити щонайменше 6 символів');
  }
  $('#register-error').textContent = '';

  return valid ? { firstName, lastName, pin } : null;
}

export function openProfileForm(editing = false) {
  $('#login-screen').hidden = true;
  $('#registration-title').textContent = editing ? 'Редагувати особисті дані' : 'Реєстрація профілю';
  $('.registration-lead').textContent = editing
    ? 'Оновіть ім’я або прізвище.'
    : 'Створіть акаунт: ім’я, прізвище та PIN потрібні, щоб бачити свої дедлайни.';
  $('#save-profile').textContent = editing ? 'Зберегти зміни' : 'Створити профіль';
  $('#cancel-profile-edit').hidden = !editing;
  $('#pin-field').hidden = editing;
  $('#go-login-row').hidden = editing;
  $('#profile-first-name').value = editing ? state.currentProfile?.firstName || '' : '';
  $('#profile-last-name').value = editing ? state.currentProfile?.lastName || '' : '';
  $('#profile-pin').value = '';
  ['first-name-error', 'last-name-error', 'pin-error', 'register-error'].forEach(id => {
    $(`#${id}`).textContent = '';
  });
  $$('#profile-form input').forEach(input => {
    input.classList.remove('invalid');
    input.setAttribute('aria-invalid', 'false');
  });
  $('#profile-registration').hidden = false;
  setTimeout(() => $('#profile-first-name').focus(), 0);
}

export function showLogin() {
  $('#profile-registration').hidden = true;
  $('#login-pin').value = '';
  $('#login-error').textContent = '';
  $('#login-screen').hidden = false;
  setTimeout(() => $('#login-pin').focus(), 0);
}

function closeProfileForm() {
  $('#profile-registration').hidden = true;
}

export function initAccountForms() {
  $('#profile-form').addEventListener('submit', async event => {
    event.preventDefault();
    const editing = !$('#cancel-profile-edit').hidden;
    const profile = validateProfile(editing);
    if (!profile) return;

    const submitButton = $('#save-profile');
    submitButton.disabled = true;
    try {
      if (editing) {
        await cloud.updateProfile({ firstName: profile.firstName, lastName: profile.lastName });
        state.currentProfile = { ...state.currentProfile, firstName: profile.firstName, lastName: profile.lastName };
        closeProfileForm();
        renderProfileHeader(); // лишаємось на сторінці профілю
        showToast('Профіль збережено');
      } else {
        await cloud.signUp(profile);
        await enterApp();
        showToast('Акаунт створено');
      }
    } catch (error) {
      $('#register-error').textContent = error.message || 'Не вдалося зберегти профіль';
    } finally {
      submitButton.disabled = false;
    }
  });

  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const pin = $('#login-pin').value;
    const error = $('#login-error');
    error.textContent = '';
    if (!pin) {
      error.textContent = 'Введіть PIN.';
      return;
    }
    const submitButton = $('#login-submit');
    submitButton.disabled = true;
    try {
      await cloud.signIn(pin);
      await enterApp();
    } catch (err) {
      error.textContent = err.message || 'Не вдалося увійти';
    } finally {
      submitButton.disabled = false;
    }
  });

  $('#go-login').addEventListener('click', showLogin);
  $('#go-register').addEventListener('click', () => openProfileForm(false));
  $('#cancel-profile-edit').addEventListener('click', () => closeProfileForm());
}
