/* Webhook Telegram: сюди Telegram надсилає повідомлення користувачів боту.
   Захищено секретним заголовком, який задається при setWebhook (secret_token). */
const { createBot } = require('./_bot');
const { db, tg } = require('./_rest');

module.exports = async (req, res) => {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== secret) {
    return res.status(401).json({ ok: false });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  try {
    const bot = createBot({ db, tg, tz: process.env.REMINDER_TZ || 'Europe/Kyiv' });
    await bot.handleUpdate(req.body);
  } catch (error) {
    // Завжди відповідаємо 200, щоб Telegram не повторював запит у нескінченному циклі
    console.error('telegram webhook error:', error && error.message);
  }
  return res.status(200).json({ ok: true });
};
