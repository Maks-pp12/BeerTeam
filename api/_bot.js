/* ЗдайВчасно — логіка Telegram-бота. Без мережі: база даних (db) і Telegram (tg) передаються ззовні,
   тому логіку можна тестувати без Supabase та Telegram. Реальні реалізації — у _rest.js.

   Синхронізація із сайтом тримається на одному правилі: бот НІЧОГО не запам'ятовує про роботи,
   а читає їх із бази в момент відповіді/надсилання. Тому:
   - здали роботу на сайті → бот не нагадує (перевірка status при кожній відправці);
   - здали роботу в боті → сайт миттєво оновлюється (Supabase Realtime);
   - змінили дедлайн/видалили роботу → нагадування перепланується (тригер у базі). */

const DONE = 'Виконано';
const CODE_RE = /^[A-Za-z0-9_-]{8,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ---------- Дати ---------- */

function dayNumber(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return null;
  return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
}

// Сьогоднішня дата YYYY-MM-DD у заданому часовому поясі.
function todayIn(tz, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function formatDate(iso) {
  const n = dayNumber(iso);
  if (n === null) return String(iso);
  return new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(n * 86400000));
}

function pluralDays(days) {
  const mod10 = days % 10;
  const mod100 = days % 100;
  if (mod10 === 1 && mod100 !== 11) return `${days} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${days} дні`;
  return `${days} днів`;
}

const esc = value => String(value ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const shortTime = t => String(t || '23:59').slice(0, 5);

/* ---------- Правило нагадувань ---------- */

// Повертає 'due' | 'lead' | null. sent — Set уже надісланих видів ('lead', 'due').
// - у день дедлайну: одне нагадування 'due';
// - раніше: одне нагадування 'lead' з дня (дедлайн − remind_days); якщо роботу додали пізніше — «наздоганяє» при найближчому запуску;
// - прострочені роботи та здані — ніколи.
function decideReminder(task, sent, today) {
  if (!task || task.status === DONE || task.remind_days === null || task.remind_days === undefined) return null;
  const due = dayNumber(task.due_date);
  const now = dayNumber(today);
  if (due === null || now === null || due < now) return null;
  if (due === now) return sent.has('due') ? null : 'due';
  if (task.remind_days > 0 && now >= due - task.remind_days && !sent.has('lead') && !sent.has('due')) return 'lead';
  return null;
}

function reminderText(task, kind, today) {
  const left = dayNumber(task.due_date) - dayNumber(today);
  const head = kind === 'due'
    ? '🔥 <b>Сьогодні дедлайн!</b>'
    : `⏰ <b>Нагадування:</b> до дедлайну ${left === 1 ? 'залишився 1 день' : `залишилось ${pluralDays(left)}`}`;
  const meta = [task.subject, task.type].filter(Boolean).map(esc).join(' · ');
  return `${head}\n\n<b>${esc(task.name)}</b>${meta ? `\n📚 ${meta}` : ''}\n📅 ${formatDate(task.due_date)}, ${shortTime(task.due_time)}`;
}

const doneKeyboard = id => ({ inline_keyboard: [[{ text: '✅ Здано', callback_data: `d:${id}` }]] });

/* ---------- Бот ---------- */

function createBot({ db, tg, tz = 'Europe/Kyiv', now = () => new Date() }) {
  const today = () => todayIn(tz, now());

  const HELP = [
    '<b>ЗдайВчасно</b> — бот-нагадувач про дедлайни.',
    '',
    '/tasks — мої незздані роботи (з кнопками «Здано»)',
    '/stop — відключити бота від акаунта',
    '',
    'Нагадування налаштовуються на сайті в полі «Нагадати» кожної роботи. Усе, що ви змінюєте тут чи на сайті, синхронізується автоматично.'
  ].join('\n');

  async function buildList(userId) {
    const tasks = await db.listActiveTasks(userId);
    const t = today();
    if (!tasks.length) return { text: '🎉 Незданих робіт немає.', markup: undefined };
    const lines = tasks.map(task => {
      const diff = dayNumber(task.due_date) - dayNumber(t);
      const mark = diff < 0 ? `❗ прострочено на ${pluralDays(-diff)}` : diff === 0 ? '🔥 сьогодні' : diff === 1 ? '⏳ завтра' : `через ${pluralDays(diff)}`;
      return `• <b>${esc(task.name)}</b>\n   ${esc(task.subject || '')} · ${formatDate(task.due_date)} (${mark})`;
    });
    const buttons = tasks
      .filter(task => dayNumber(task.due_date) >= dayNumber(t)) // прострочені здати не можна
      .slice(0, 10)
      .map(task => [{ text: `✅ ${String(task.name).slice(0, 40)}`, callback_data: `l:${task.id}` }]);
    return { text: `<b>Незданих робіт: ${tasks.length}</b>\n\n${lines.join('\n')}`, markup: buttons.length ? { inline_keyboard: buttons } : undefined };
  }

  async function handleStart(chatId, arg) {
    if (!arg) {
      const link = await db.getLinkByChat(chatId);
      await tg.sendMessage(chatId, link
        ? `Бот уже підключений до вашого акаунта ✅\n\n${HELP}`
        : 'Привіт! Щоб підключити бота, відкрийте сайт ЗдайВчасно → «Профіль» → «Підключити бота».');
      return;
    }
    if (!CODE_RE.test(arg)) {
      await tg.sendMessage(chatId, 'Невірний код підключення. Створіть новий на сайті: «Профіль» → «Підключити бота».');
      return;
    }
    const link = await db.findLinkByCode(arg, now().toISOString());
    if (!link) {
      await tg.sendMessage(chatId, 'Код недійсний або прострочений (діє 15 хвилин). Створіть новий на сайті: «Профіль» → «Підключити бота».');
      return;
    }
    await db.linkChat(link.user_id, chatId);
    const name = await db.getProfileName(link.user_id);
    await tg.sendMessage(chatId, `✅ Готово${name ? `, ${esc(name)}` : ''}! Акаунт підключено.\n\n${HELP}`);
  }

  async function handleMessage(message) {
    const chatId = message.chat.id;
    const text = String(message.text || '').trim();
    const [command, arg] = text.split(/\s+/);
    const cmd = command.split('@')[0].toLowerCase();

    if (cmd === '/start') return handleStart(chatId, arg);
    if (cmd === '/help') return tg.sendMessage(chatId, HELP);

    const link = await db.getLinkByChat(chatId);
    if (!link) {
      return tg.sendMessage(chatId, 'Бот ще не підключений до акаунта. Відкрийте сайт → «Профіль» → «Підключити бота».');
    }
    if (cmd === '/tasks') {
      const { text: body, markup } = await buildList(link.user_id);
      return tg.sendMessage(chatId, body, markup);
    }
    if (cmd === '/stop') {
      await db.unlinkChat(chatId);
      return tg.sendMessage(chatId, 'Бот відключено від акаунта. Нагадувань більше не буде. Підключити знову можна на сайті.');
    }
    return tg.sendMessage(chatId, 'Не розумію цю команду.\n\n' + HELP);
  }

  async function handleCallback(cb) {
    const chatId = cb.message?.chat?.id;
    const messageId = cb.message?.message_id;
    const [kind, taskId] = String(cb.data || '').split(':');
    if (!chatId || !['d', 'l'].includes(kind) || !UUID_RE.test(taskId || '')) {
      return tg.answerCallback(cb.id, 'Невідома дія');
    }
    const link = await db.getLinkByChat(chatId);
    if (!link) return tg.answerCallback(cb.id, 'Бот не підключений до акаунта');

    const task = await db.getTask(link.user_id, taskId);
    let toast;
    if (!task) toast = 'Роботу не знайдено (можливо, її видалено)';
    else if (task.status === DONE) toast = 'Уже здано ✅';
    else if (dayNumber(task.due_date) < dayNumber(today())) toast = 'Прострочену роботу вже не можна здати';
    else {
      await db.markDone(link.user_id, taskId);
      toast = '✅ Позначено як здане';
    }
    await tg.answerCallback(cb.id, toast);

    // Оновлюємо повідомлення за актуальним станом бази
    if (kind === 'l') {
      const { text, markup } = await buildList(link.user_id);
      await tg.editMessage(chatId, messageId, text, markup);
    } else if (task && (task.status === DONE || toast.startsWith('✅'))) {
      await tg.editMessage(chatId, messageId, `✅ <b>Здано:</b> ${esc(task.name)}`);
    }
  }

  async function handleUpdate(update) {
    if (update?.message?.text) return handleMessage(update.message);
    if (update?.callback_query) return handleCallback(update.callback_query);
  }

  // Запускається за розкладом (Vercel Cron). Ідемпотентний: повторний запуск не дублює повідомлення.
  async function runReminders() {
    const t = today();
    const candidates = await db.listReminderCandidates(t);
    const result = { checked: candidates.length, sent: 0, skipped: 0, failed: 0 };
    for (const { task, chatId, sent } of candidates) {
      const kind = decideReminder(task, sent, t);
      if (!kind) { result.skipped++; continue; }
      try {
        await tg.sendMessage(chatId, reminderText(task, kind, t), doneKeyboard(task.id));
        await db.recordSent(task.id, kind);
        result.sent++;
      } catch (error) {
        result.failed++;
        if (error && (error.code === 403 || /chat not found/i.test(error.message || ''))) await db.unlinkChat(chatId); // бота заблоковано / чат недійсний
        console.error('reminder failed', task.id, error && error.message);
      }
    }
    return result;
  }

  return { handleUpdate, runReminders };
}

module.exports = { createBot, decideReminder, reminderText, todayIn, dayNumber, formatDate };
