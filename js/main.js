/* ЗдайВчасно — точка входу інтерфейсу (ES-модуль).
   Логіка даних, дат, сортування й лічильників — у js/backend/*.js (звичайні <script> ПЕРЕД цим модулем).
   Робота з базою даних — js/cloud/, спільні речі — js/core/, екрани та вікна — js/features/. */

import { initProfileView } from './features/profile-view.js';
import { initSubjects } from './features/subjects.js';
import { initNavigation } from './features/navigation.js';
import { initWorksList } from './features/works-list.js';
import { initWorkForm } from './features/work-form.js';
import { initDeleteConfirm } from './features/delete-confirm.js';
import { initGradeModal } from './features/grade-modal.js';
import { initAccountForms } from './features/account-forms.js';
import { bootstrap } from './features/session.js';

initProfileView();   // створює сторінку профілю — першою, до решти обробників
initSubjects();
initNavigation();
initWorksList();
initWorkForm();
initDeleteConfirm();
initGradeModal();
initAccountForms();

bootstrap();
