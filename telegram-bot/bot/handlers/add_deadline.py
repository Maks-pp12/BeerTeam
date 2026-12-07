from datetime import date, datetime

from telegram import Update
from telegram.ext import (
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
    ConversationHandler,
    MessageHandler,
    filters,
)

from bot.config import settings
from bot.constants import (
    CHOOSE_COUNT,
    CHOOSE_LEAD,
    CHOOSE_MODE,
    CHOOSE_SUBJECT,
    ENTER_DATE,
    ENTER_DEADLINE_TIME,
    ENTER_DAILY_TIME,
    ENTER_TITLE,
    MODE_BEFORE,
    SUBJECTS,
)
from bot.handlers.deadlines import format_saved_deadline, get_subject, save_deadline_from_form
from bot.keyboards.menus import (
    main_menu,
    lead_time_menu,
    reminder_count_menu,
    reminder_mode_menu,
    subjects_menu,
)


async def begin_add(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    query = update.callback_query
    await query.answer()
    await query.edit_message_text("Оберіть предмет:", reply_markup=subjects_menu())
    return CHOOSE_SUBJECT


async def choose_subject(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    query = update.callback_query
    await query.answer()

    if query.data == "cancel":
        return await finish_cancel(query, context)

    subject_index = int(query.data.split(":")[1])
    if not 0 <= subject_index < len(SUBJECTS):
        await query.edit_message_text("Невідомий предмет.", reply_markup=main_menu())
        return ConversationHandler.END

    context.user_data["subject"] = get_subject(subject_index)
    await query.edit_message_text("Введіть назву роботи:")
    return ENTER_TITLE


async def enter_title(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    title = update.message.text.strip()
    if not 2 <= len(title) <= 180:
        await update.message.reply_text(
            "Назва має містити від 2 до 180 символів. Спробуйте ще раз:"
        )
        return ENTER_TITLE

    context.user_data["title"] = title
    await update.message.reply_text(
        "Введіть дату дедлайну у форматі ДД.ММ.РРРР (наприклад, 15.12.2026):"
    )
    return ENTER_DATE


async def enter_date(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    try:
        deadline_date = datetime.strptime(
            update.message.text.strip(), "%d.%m.%Y"
        ).date()
        if deadline_date < datetime.now(settings.timezone).date():
            raise ValueError
    except ValueError:
        await update.message.reply_text(
            "Дата неправильна або вже минула. Формат: ДД.ММ.РРРР."
        )
        return ENTER_DATE

    context.user_data["deadline_date"] = deadline_date
    await update.message.reply_text(
        "Введіть час дедлайну у форматі ГГ:ХХ (наприклад, 23:59):"
    )
    return ENTER_DEADLINE_TIME


async def enter_deadline_time(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    try:
        deadline_time = datetime.strptime(
            update.message.text.strip(), "%H:%M"
        ).time()
    except ValueError:
        await update.message.reply_text("Введіть час у форматі ГГ:ХХ, наприклад 18:00.")
        return ENTER_DEADLINE_TIME

    deadline = datetime.combine(
        context.user_data["deadline_date"],
        deadline_time,
        tzinfo=settings.timezone,
    )
    if deadline <= datetime.now(settings.timezone):
        await update.message.reply_text("Цей дедлайн уже минув. Введіть майбутній час:")
        return ENTER_DEADLINE_TIME

    context.user_data["deadline"] = deadline
    await update.message.reply_text(
        "Як нагадувати?",
        reply_markup=reminder_mode_menu(),
    )
    return CHOOSE_MODE


async def choose_mode(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    query = update.callback_query
    await query.answer()

    if query.data == "cancel":
        return await finish_cancel(query, context)

    mode = query.data.split(":")[1]
    context.user_data["mode"] = mode

    if mode == MODE_BEFORE:
        await query.edit_message_text(
            "За скільки часу до дедлайну надіслати перше нагадування?",
            reply_markup=lead_time_menu(),
        )
        return CHOOSE_LEAD

    await query.edit_message_text(
        "О котрій годині щодня нагадувати? Введіть ГГ:ХХ, наприклад 09:00:"
    )
    return ENTER_DAILY_TIME


async def choose_lead(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    query = update.callback_query
    await query.answer()
    context.user_data["lead_minutes"] = int(query.data.split(":")[1])
    await query.edit_message_text(
        "О котрій годині надсилати наступні щоденні нагадування? Введіть ГГ:ХХ:"
    )
    return ENTER_DAILY_TIME


async def enter_daily_time(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    try:
        daily_time = datetime.strptime(update.message.text.strip(), "%H:%M").time()
    except ValueError:
        await update.message.reply_text("Неправильний формат. Наприклад: 09:00.")
        return ENTER_DAILY_TIME

    context.user_data["daily_time"] = daily_time.strftime("%H:%M")
    await update.message.reply_text(
        "Скільки разів нагадувати?",
        reply_markup=reminder_count_menu(),
    )
    return CHOOSE_COUNT


async def choose_count(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    query = update.callback_query
    await query.answer()
    data = context.user_data
    data["max_reminders"] = int(query.data.split(":")[1])

    task_id = save_deadline_from_form(query.message.chat_id, data)
    await query.edit_message_text(
        format_saved_deadline(data, task_id),
        reply_markup=main_menu(),
    )
    context.user_data.clear()
    return ConversationHandler.END


async def cancel(update: Update, context: ContextTypes.DEFAULT_TYPE) -> int:
    context.user_data.clear()
    await update.message.reply_text(
        "Створення скасовано.",
        reply_markup=main_menu(),
    )
    return ConversationHandler.END


async def finish_cancel(query, context: ContextTypes.DEFAULT_TYPE) -> int:
    context.user_data.clear()
    await query.edit_message_text(
        "Створення скасовано.",
        reply_markup=main_menu(),
    )
    return ConversationHandler.END


def build_add_deadline_conversation() -> ConversationHandler:
    return ConversationHandler(
        entry_points=[CallbackQueryHandler(begin_add, pattern="^add$")],
        states={
            CHOOSE_SUBJECT: [
                CallbackQueryHandler(choose_subject, pattern=r"^(subject:\d+|cancel)$")
            ],
            ENTER_TITLE: [MessageHandler(filters.TEXT & ~filters.COMMAND, enter_title)],
            ENTER_DATE: [MessageHandler(filters.TEXT & ~filters.COMMAND, enter_date)],
            ENTER_DEADLINE_TIME: [
                MessageHandler(filters.TEXT & ~filters.COMMAND, enter_deadline_time)
            ],
            CHOOSE_MODE: [
                CallbackQueryHandler(choose_mode, pattern=r"^(mode:before|mode:daily|cancel)$")
            ],
            CHOOSE_LEAD: [CallbackQueryHandler(choose_lead, pattern=r"^lead:\d+$")],
            ENTER_DAILY_TIME: [
                MessageHandler(filters.TEXT & ~filters.COMMAND, enter_daily_time)
            ],
            CHOOSE_COUNT: [CallbackQueryHandler(choose_count, pattern=r"^count:\d+$")],
        },
        fallbacks=[CommandHandler("cancel", cancel)],
        allow_reentry=True,
    )
