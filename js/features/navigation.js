/* ЗдайВчасно — навігація: розділи меню, фільтри, пошук, сортування, кнопка «Нова робота». */

import { $, $$ } from '../core/dom.js';
import { state } from '../core/state.js';
import { isProfileOpen, showProfile } from './profile-view.js';
import { render } from './works-list.js';
import { openModal } from './work-form.js';

export function setActiveNav(nav) {
  $$('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.nav === nav));
  $$('.subject').forEach(item => item.classList.remove('active'));
}

export function resetChip(value = 'all') {
  state.currentChip = value;
  $$('.filter-chip').forEach(item => item.classList.toggle('selected', item.dataset.filter === value));
}

export function initNavigation() {
  $('#search').addEventListener('input', render);
  $('#sort').addEventListener('change', render);
  $('#add-work').addEventListener('click', () => {
    if (isProfileOpen()) {
      showProfile(false);
      setActiveNav('all');
      render();
    } else openModal();
  });

  $$('[data-filter]').forEach(button => button.addEventListener('click', () => {
    $$('.filter-chip').forEach(item => item.classList.remove('selected'));
    button.classList.add('selected');
    state.currentChip = button.dataset.filter;
    render();
  }));

  $$('.nav-item').forEach(button => button.addEventListener('click', () => {
    const nav = button.dataset.nav;
    setActiveNav(nav);
    showProfile(nav === 'profile');
    if (nav !== 'profile') {
      state.currentNav = nav;
      state.currentSubject = null;
      resetChip('all');
      render();
    }
  }));
}
