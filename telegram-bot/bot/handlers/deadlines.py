from datetime import date, datetime

from telegram import Update
from telegram.ext import ContextTypes

from bot.config import settings
from bot.constants import SUBJECTS, UNLIMITED_REMINDERS
from bot.database.tasks import (
    create_task,
    delete_task,
    get_active_tasks,
    get_task,
    mark_task_done,
)
from bot.keyboards.menus import main_menu, task_list_menu
from bot.utils.dates import datetime_from_db, format_datetime


async def show_tasks(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    query = update.callback_query
    await query.answer()
    tasks = get_active_tasks(query.message.chat_id)

    if not tasks:
        await query.edit_message_text(
            "Активних дедлайнів поки немає.",
            reply_markup=main_menu(),
        )
        return

    lines = ["📚 Твої активні дедлайни:\n"]
    for task in tasks:
        deadline = datetime_from_db(task["deadline_at"])
        lines.append(
            f"#{task['id']} · {task['subject']}\n"
            f"📝 {task['title']}\n"
            f"До: {format_datetime(deadline)}\n"
        )

    await query.edit_message_text(
        "\n".join(lines),
        reply_markup=task_list_menu(tasks),
    )


async def task_action(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    query = update.callback_query
    await query.answer()
    action, raw_task_id = query.data.split(":")
    task_id = int(raw_task_id)
    task = get_task(task_id, query.message.chat_id)

    if task is None:
        await query.edit_message_text(
            "Цей дедлайн не знайдено.",
            reply_markup=main_menu(),
        )
        return

    if action == "done":
        mark_task_done(task_id, query.message.chat_id)
        message = f"✅ Роботу «{task['title']}» позначено як здану."
    else:
        delete_task(task_id, query.message.chat_id)
        message = "Дедлайн видалено."

    await query.edit_message_text(message, reply_markup=main_menu())


def save_deadline_from_form(chat_id: int, data: dict) -> int:
    deadline = data["deadline"]
    return create_task(
        chat_id=chat_id,
        subject=data["subject"],
        title=data["title"],
        deadline=deadline,
        mode=data["mode"],
        lead_minutes=data.get("lead_minutes"),
        daily_time=data["daily_time"],
        max_reminders=data["max_reminders"],
    )


def get_subject(index: int) -> str:
    return SUBJECTS[index]


def format_saved_deadline(data: dict, task_id: int) -> str:
    count = data["max_reminders"]
    count_text = "до дедлайну" if count == UNLIMITED_REMINDERS else str(count)
    return (
        "✅ Дедлайн збережено!\n\n"
        f"📚 {data['subject']}\n"
        f"📝 {data['title']}\n"
        f"🗓 {format_datetime(data['deadline'])}\n"
        f"🔔 Нагадувань: {count_text}\n"
        f"🆔 Номер: {task_id}"
    )
