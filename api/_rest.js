/* Реальні реалізації db (Supabase REST / PostgREST) і tg (Telegram Bot API) для _bot.js.
   Працюють із service_role ключем, який існує ТІЛЬКИ в змінних середовища Vercel. */

const DONE = 'Виконано';
const TASK_FIELDS = 'id,user_id,name,subject,type,due_date,due_time,status,remind_days';

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Не задано змінну середовища ${name}`);
  return value;
}

async function rest(path, { method = 'GET', body, prefer } = {}) {
  const base = env('SUPABASE_URL').replace(/\/$/, '');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const response = await fetch(`${base}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Supabase ${method} ${path.split('?')[0]} → ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const q = encodeURIComponent;

const db = {
  async findLinkByCode(code, nowIso) {
    const rows = await rest(`telegram_links?select=user_id&link_code=eq.${q(code)}&link_expires=gt.${q(nowIso)}&limit=1`);
    return rows[0] || null;
  },

  // Один чат — один акаунт: спершу відв'язуємо цей чат від інших акаунтів.
  async linkChat(userId, chatId) {
    await rest(`telegram_links?chat_id=eq.${chatId}`, { method: 'PATCH', body: { chat_id: null } });
    await rest(`telegram_links?user_id=eq.${q(userId)}`, {
      method: 'PATCH',
      body: { chat_id: chatId, link_code: null, link_expires: null }
    });
  },

  async getLinkByChat(chatId) {
    const rows = await rest(`telegram_links?select=user_id&chat_id=eq.${chatId}&limit=1`);
    return rows[0] || null;
  },

  async unlinkChat(chatId) {
    await rest(`telegram_links?chat_id=eq.${chatId}`, { method: 'PATCH', body: { chat_id: null } });
  },

  async getProfileName(userId) {
    const rows = await rest(`profiles?select=first_name&id=eq.${q(userId)}&limit=1`);
    return rows[0]?.first_name || '';
  },

  async listActiveTasks(userId) {
    return rest(`tasks?select=${TASK_FIELDS}&user_id=eq.${q(userId)}&status=neq.${q(DONE)}&order=due_date.asc,due_time.asc&limit=50`);
  },

  async getTask(userId, taskId) {
    const rows = await rest(`tasks?select=${TASK_FIELDS}&id=eq.${q(taskId)}&user_id=eq.${q(userId)}&limit=1`);
    return rows[0] || null;
  },

  async markDone(userId, taskId) {
    await rest(`tasks?id=eq.${q(taskId)}&user_id=eq.${q(userId)}`, { method: 'PATCH', body: { status: DONE } });
  },

  // Незздані роботи з увімкненим нагадуванням, дедлайн яких ще не минув, і користувачі з підключеним ботом.
  async listReminderCandidates(todayIso) {
    const tasks = await rest(
      `tasks?select=${TASK_FIELDS}&status=neq.${q(DONE)}&remind_days=not.is.null&due_date=gte.${q(todayIso)}&order=due_date.asc&limit=1000`
    );
    if (!tasks.length) return [];
    const userIds = [...new Set(tasks.map(t => t.user_id))];
    const links = await rest(`telegram_links?select=user_id,chat_id&chat_id=not.is.null&user_id=in.(${userIds.map(q).join(',')})`);
    const chatByUser = new Map(links.map(l => [l.user_id, l.chat_id]));
    const linked = tasks.filter(t => chatByUser.has(t.user_id));
    if (!linked.length) return [];
    const sentRows = await rest(`reminders_sent?select=task_id,kind&task_id=in.(${linked.map(t => q(t.id)).join(',')})`);
    const sentByTask = new Map();
    for (const row of sentRows) {
      if (!sentByTask.has(row.task_id)) sentByTask.set(row.task_id, new Set());
      sentByTask.get(row.task_id).add(row.kind);
    }
    return linked.map(task => ({
      task,
      chatId: chatByUser.get(task.user_id),
      sent: sentByTask.get(task.id) || new Set()
    }));
  },

  async recordSent(taskId, kind) {
    await rest('reminders_sent', {
      method: 'POST',
      body: { task_id: taskId, kind },
      prefer: 'resolution=ignore-duplicates,return=minimal'
    });
  }
};

async function telegram(method, payload) {
  const response = await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!data.ok) {
    const error = new Error(data.description || `Telegram ${method} → ${response.status}`);
    error.code = data.error_code || response.status;
    throw error;
  }
  return data.result;
}

const tg = {
  sendMessage: (chatId, text, replyMarkup) =>
    telegram('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: replyMarkup }),
  answerCallback: (id, text) => telegram('answerCallbackQuery', { callback_query_id: id, text }),
  // «message is not modified» — не помилка
  editMessage: (chatId, messageId, text, replyMarkup) =>
    telegram('editMessageText', { chat_id: chatId, message_id: messageId, text, parse_mode: 'HTML', reply_markup: replyMarkup || { inline_keyboard: [] } })
      .catch(error => { if (!/not modified/i.test(error.message)) throw error; })
};

module.exports = { db, tg };
