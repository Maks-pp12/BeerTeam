# ЗдайВчасно

Сайт для відстеження студентських завдань і дедлайнів. Команда проєкту: BeerTeam.

## Основні функції
- додавання, редагування та видалення робіт;
- сортування за дедлайнами (прострочені → сьогодні → далі, здані внизу);
- позначка «Здано» та облік отриманих балів;
- фільтри, пошук, лічильники за розділами та предметами;
- профіль користувача зі статистикою балів;
- прострочену роботу вже не можна позначити як здану.

## Технологічний стек
HTML, CSS, JavaScript (без збірки), Supabase (Postgres + Auth). localStorage використовується лише як кеш поточного користувача.

## Структура
| Шлях | Призначення |
|---|---|
| `index.html` | розмітка сторінки |
| `config.js` | URL та anon-ключ Supabase |
| `supabase.sql` | схема бази даних і правила доступу (можна запускати повторно) |
| `css/` | стилі, розбиті за призначенням; підключаються в `index.html` **у порядку списку** (від цього залежить каскад) |
| `js/main.js` | точка входу інтерфейсу (ES-модуль): ініціалізує всі екрани |
| `js/backend/` | логіка без DOM-залежностей: `deadline-sorting.js` (`DeadlineSorting`), `work-backend.js` (`WorkBackend`), `work-stats.js` (`WorkStats`) |
| `js/cloud/` | робота з базою: `client.js` (підключення, помилки), `auth.js`, `profile.js`, `tasks.js`, `local-store.js` (демо-режим), `index.js` (єдиний вхід) |
| `js/core/` | спільне: `state.js` (стан), `dom.js` (допоміжні функції), `dates.js`, `globals.js`, `legacy-storage.js` |
| `js/features/` | екрани та вікна: `works-list.js`, `work-form.js`, `grade-modal.js`, `delete-confirm.js`, `subjects.js`, `navigation.js`, `profile-view.js`, `account-forms.js`, `session.js`, `grades.js` |
| `icons-assets/` | іконки інтерфейсу |
| `telegram-bot/` | окремий Telegram-бот на Python (зі своїм `README.md`); із сайтом не пов'язаний |

## База даних (Supabase)
У кожного користувача свій акаунт (Telegram username + PIN) і свої роботи. Таблиці: `profiles` (ім'я, прізвище, Telegram) і `tasks` (робота — дедлайн та інші поля). Правила RLS гарантують, що користувач бачить і змінює лише свої дані.

1. Створіть проєкт на [supabase.com](https://supabase.com).
2. **SQL Editor** → вставте вміст `supabase.sql` → **Run**.
3. **Authentication → Providers → Email**: вимкніть **Confirm email** (інакше реєстрація не завершиться).
4. **Project Settings → API**: скопіюйте *Project URL* і ключ *anon public* у `config.js`.
   Ключ `service_role` у проєкт вставляти **не можна**.

**Демо-режим.** Поки `config.js` не заповнено, сайт працює без бази: вхід, реєстрація, роботи й статистика є, але акаунти й дані зберігаються лише в localStorage цього браузера (угорі сторінки показується жовта плашка). Щойно впишете URL і ключ Supabase, сайт сам перейде на базу (демо-дані в базу не переносяться).

## Запуск локально
Сайт використовує ES-модулі, тому відкриття `index.html` подвійним кліком (`file://`) не працюватиме. Потрібен локальний сервер:

```bash
npx serve .
# або: python3 -m http.server 8000  →  http://localhost:8000
```
Можна також скористатися розширенням Live Server у VS Code.

## Деплой
Статичний сайт: спершу налаштуйте Supabase і заповніть `config.js`, потім на Vercel імпортуйте репозиторій (Framework Preset — Other, без команди збірки).

## Самоперевірка
У консолі браузера: `WorkBackend.selfTest()`, `DeadlineSorting.selfTest()`, `WorkStats.selfTest()`.
Для тестування дат можна відкрити сторінку з параметром `?today=2026-12-31`.

## Команда
PM, Frontend, Backend, Designer, QA.
