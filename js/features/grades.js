/* ЗдайВчасно — перевірка та допоміжні функції для оцінок (балів). */

export function hasGrade(work) {
  return work.score !== null && work.score !== undefined && work.score !== '' &&
    work.maxScore !== null && work.maxScore !== undefined && work.maxScore !== '';
}

export function validateGrade(score, maxScore) {
  const scoreEmpty = String(score ?? '').trim() === '';
  const maxScoreEmpty = String(maxScore ?? '').trim() === '';
  if (scoreEmpty && maxScoreEmpty) return null;
  const scoreValue = scoreEmpty ? null : Number(score);
  const maxScoreValue = maxScoreEmpty ? null : Number(maxScore);
  if (!scoreEmpty && (!Number.isFinite(scoreValue) || scoreValue < 0)) {
    return { message: 'Отримана кількість балів не може бути від’ємною.', scoreError: 'Введіть невід’ємне число.', maxScoreError: '' };
  }
  if (!maxScoreEmpty && (!Number.isFinite(maxScoreValue) || maxScoreValue < 0)) {
    return { message: 'Максимальна кількість балів не може бути від’ємною.', scoreError: '', maxScoreError: 'Введіть невід’ємне число.' };
  }
  if (!maxScoreEmpty && maxScoreValue === 0) {
    return {
      message: 'Максимальна кількість балів має бути більшою за нуль.',
      scoreError: scoreEmpty ? 'Вкажіть отримані бали.' : '',
      maxScoreError: 'Максимум балів має бути більшим за нуль.'
    };
  }
  if (scoreEmpty || maxScoreEmpty) {
    return {
      message: 'Заповніть обидва поля оцінки.',
      scoreError: scoreEmpty ? 'Вкажіть отримані бали.' : '',
      maxScoreError: maxScoreEmpty ? 'Вкажіть максимальну кількість балів.' : ''
    };
  }
  if (scoreValue > maxScoreValue) {
    return { message: 'Отримані бали не можуть перевищувати максимальні.', scoreError: 'Отримані бали більші за максимум.', maxScoreError: '' };
  }
  return null;
}
