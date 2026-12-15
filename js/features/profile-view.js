/* ЗдайВчасно — сторінка профілю: статистика, оцінки, бали за предметами. */

import { $, escapeHtml } from '../core/dom.js';
import { WorkStats, STATUS } from '../core/globals.js';
import { state } from '../core/state.js';
import { dateText } from '../core/dates.js';
import { hasGrade } from './grades.js';
import { updateSubtitle } from './works-list.js';
import { openProfileForm } from './account-forms.js';
import { openGradeModal } from './grade-modal.js';
import { logout } from './session.js';

const profileView = document.createElement('section');
profileView.id = 'profile-view';
profileView.hidden = true;
profileView.className = 'profile-view';
profileView.innerHTML = `
<section class="profile-summary">
  <div class="profile-person">
    <div class="profile-avatar"><span class="profile-icon-mask user-icon" aria-hidden="true"></span></div>
    <div><h2 id="profile-display-name">Ім’я не вказано</h2><p id="profile-display-telegram">Особисті дані ще не додано</p></div>
  </div>
  <button type="button" class="profile-edit-btn" id="edit-profile">Редагувати дані</button>
  <button type="button" class="profile-edit-btn profile-logout-btn" id="logout-btn">Вийти</button>
  <div class="profile-metrics">
    <div><strong id="profile-total">0</strong><span>Усього робіт</span></div>
    <div><strong id="profile-progress">0</strong><span>В процесі</span></div>
    <div><strong id="profile-done">0</strong><span>Виконано</span></div>
    <div class="profile-overdue"><strong id="profile-overdue">0</strong><span>Прострочено</span></div>
  </div>
</section>

<section class="profile-kpis">
  <article class="profile-kpi"><h3>Загальна кількість отриманих балів <span class="profile-icon-mask grid-icon" aria-hidden="true"></span></h3><div class="profile-progress-line"><i id="profile-score-progress"></i></div><p id="profile-score-note">Оцінок ще немає — ще не нуль балів.</p></article>
  <article class="profile-kpi"><h3>Оцінено заданих робіт <span class="profile-icon-mask check-icon" aria-hidden="true"></span></h3><strong class="profile-big-number" id="profile-rated">0 із 0</strong><p id="profile-rated-note">Бали ще не внесено до жодної роботи.</p></article>
  <article class="profile-kpi"><h3>Очікують внесення балів <span class="profile-icon-mask clock-icon" aria-hidden="true"></span></h3><strong class="profile-big-number" id="profile-unrated">0</strong><p id="profile-unrated-note">Додайте отримані та максимальні бали.</p></article>
</section>

<section class="profile-table-card">
  <header class="profile-card-heading"><h3>Здані роботи <span id="profile-graded-count">0</span></h3><p id="profile-ungraded-summary">Оцінок ще немає</p></header>
  <div class="profile-table-wrap"><table class="profile-table"><thead><tr><th>РОБОТА / ПРЕДМЕТ</th><th>ДАТА</th><th>СТАТУС</th><th>ОТРИМАНО / МАКС.</th><th>ДІЯ</th></tr></thead><tbody id="profile-graded-list"></tbody></table></div>
  <footer class="profile-card-footer">Внести отримані та максимальні бали. Після збереження оцінку можна редагувати.</footer>
</section>

<section class="subject-grades">
  <header><h3>Бали за предметами</h3><p>Лише предмети із зданими роботами</p></header>
  <div class="subject-grade-grid" id="subject-grade-grid"></div>
  <p class="subject-grades-footer">Підсумок зміниться після внесення першої оцінки. Роботи без балів не враховуються у сумі.</p>
</section>`;

export function isProfileOpen() {
  return !profileView.hidden;
}

export function renderProfileHeader() {
  $('#profile-display-name').textContent = state.currentProfile
    ? `${state.currentProfile.firstName} ${state.currentProfile.lastName}`
    : 'Ім’я не вказано';
  $('#profile-display-telegram').textContent = state.currentProfile?.telegram || 'Telegram не вказано';
}

export function renderProfileJournal() {
  const stats = WorkStats.getCounters(state.works).stats;
  $('#profile-total').textContent = stats.total;
  $('#profile-progress').textContent = stats.inProgress;
  $('#profile-done').textContent = stats.done;
  $('#profile-overdue').textContent = stats.overdue;

  const completedWorks = state.works.filter(work => work.status === STATUS.DONE);
  const gradedWorks = completedWorks.filter(hasGrade);
  const ungradedCount = completedWorks.length - gradedWorks.length;
  const totalScore = gradedWorks.reduce((sum, work) => sum + Number(work.score), 0);
  const totalMaxScore = gradedWorks.reduce((sum, work) => sum + Number(work.maxScore), 0);

  $('#profile-graded-count').textContent = completedWorks.length;
  $('#profile-score-progress').style.width = totalMaxScore
    ? `${Math.min(100, totalScore / totalMaxScore * 100)}%`
    : '0%';
  $('#profile-score-note').textContent = gradedWorks.length
    ? `${totalScore} отримано з ${totalMaxScore} можливих балів.`
    : 'Оцінок ще немає — ще не нуль балів.';
  $('#profile-rated').textContent = `${gradedWorks.length} із ${completedWorks.length}`;
  $('#profile-rated-note').textContent = gradedWorks.length
    ? `Оцінок внесено: ${gradedWorks.length}.`
    : 'Бали ще не внесено до жодної роботи.';
  $('#profile-unrated').textContent = ungradedCount;
  $('#profile-unrated-note').textContent = !completedWorks.length
    ? 'Здайте роботу, щоб додати оцінку.'
    : ungradedCount
      ? 'Додайте отримані та максимальні бали.'
      : 'Усі здані роботи оцінені.';
  $('#profile-ungraded-summary').textContent = !completedWorks.length
    ? 'Зданих робіт немає'
    : ungradedCount
      ? `Очікують оцінювання: ${ungradedCount}`
      : 'Усі роботи оцінені';

  $('#profile-graded-list').innerHTML = completedWorks.length
    ? completedWorks.map(work => {
      const isGraded = hasGrade(work);
      return `<tr>
        <td><strong>${escapeHtml(work.name)}</strong><small>${escapeHtml(work.subject)}</small></td>
        <td>${dateText(work.date)}</td>
        <td><span class="status-pill status-done">Здано</span></td>
        <td><b>${isGraded ? `${escapeHtml(work.score)} / ${escapeHtml(work.maxScore)}` : '— / —'}</b><small>${isGraded ? 'Бали внесено' : 'Бали не внесено'}</small></td>
        <td><button class="profile-grade-btn" type="button" data-grade-id="${escapeHtml(work.id)}">${isGraded ? 'Редагувати' : 'Внести бали'}</button></td>
      </tr>`;
    }).join('')
    : '<tr><td class="profile-empty" colspan="5">Зданих робіт поки немає.</td></tr>';

  const subjectGroups = completedWorks.reduce((groups, work) => {
    const group = groups.find(item => item.subject === work.subject);
    if (group) group.works.push(work);
    else groups.push({ subject: work.subject, works: [work] });
    return groups;
  }, []);

  $('#subject-grade-grid').innerHTML = subjectGroups.length
    ? subjectGroups.map(group => {
      const graded = group.works.filter(hasGrade);
      const score = graded.reduce((sum, work) => sum + Number(work.score), 0);
      const maxScore = graded.reduce((sum, work) => sum + Number(work.maxScore), 0);
      return `<article><h4>${escapeHtml(group.subject)}</h4><div><strong>${graded.length ? `${score} / ${maxScore}` : '—'}</strong><span>${group.works.length} зданих · ${graded.length} оцінених</span></div><p>${graded.length ? 'Підсумок за оціненими роботами' : 'Ще немає балів'}</p></article>`;
    }).join('')
    : '<p class="subject-empty">Зданих робіт поки немає.</p>';
}

export function showProfile(show) {
  ['.stats-grid', '.toolbar', '.table-wrap', '.mobile-note'].forEach(selector => $(selector).hidden = show);
  profileView.hidden = !show;
  $('.search-box').hidden = show;
  $('#add-work').textContent = show ? '← До списку робіт' : '＋ Нова робота';
  $('#add-work').classList.toggle('back-to-works', show);
  $('h1').textContent = show ? 'Мій профіль' : 'Мої роботи';
  if (show) {
    renderProfileHeader();
    renderProfileJournal();
  }
  updateSubtitle();
}

export function initProfileView() {
  $('.main-content').appendChild(profileView);

  profileView.addEventListener('click', event => {
    if (event.target.closest('#edit-profile')) openProfileForm(true);
    if (event.target.closest('#logout-btn')) logout();
    const gradeButton = event.target.closest('[data-grade-id]');
    if (gradeButton) {
      const work = state.works.find(item => String(item.id) === String(gradeButton.dataset.gradeId));
      if (work?.status === STATUS.DONE) openGradeModal(work);
    }
  });
}
