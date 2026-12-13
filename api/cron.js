/* Щоденне відправлення нагадувань (Vercel Cron, див. vercel.json).
   Vercel сам додає заголовок Authorization: Bearer <CRON_SECRET>. Вручну: curl -H "Authorization: Bearer ..." https://сайт/api/cron */
const { createBot } = require('./_bot');
const { db, tg } = require('./_rest');

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false });
  }
  try {
    const bot = createBot({ db, tg, tz: process.env.REMINDER_TZ || 'Europe/Kyiv' });
    const result = await bot.runReminders();
    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error('cron error:', error && error.message);
    return res.status(500).json({ ok: false, error: String(error && error.message) });
  }
};
