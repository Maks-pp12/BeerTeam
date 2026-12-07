from telegram import Update
from telegram.ext import ContextTypes

from bot.keyboards.menus import main_menu


async def start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(
        "Привіт! Я бот-нагадувач для «ЗдайВчасно».\n\n"
        "Тут можна додавати навчальні дедлайни, вибирати час і кількість нагадувань.",
        reply_markup=main_menu(),
    )


async def show_help(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    query = update.callback_query
    await query.answer()
    await query.edit_message_text(
        "Як користуватися:\n"
        "1. Додай роботу та її дедлайн.\n"
        "2. Обери режим нагадувань.\n"
        "3. Вкажи кількість повідомлень.\n\n"
        "«За певний час» — перше нагадування надходить за вибраний проміжок "
        "до дедлайну, наступні — щодня у вибраний час.\n"
        "«Щодня» — нагадування надходять щодня у вибраний час.\n\n"
        "Часовий пояс: Europe/Kyiv.",
        reply_markup=main_menu(),
    )


async def back_to_menu(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    query = update.callback_query
    await query.answer()
    await query.edit_message_text("Головне меню:", reply_markup=main_menu())
