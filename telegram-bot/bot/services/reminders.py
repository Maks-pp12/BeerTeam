import logging
from datetime import datetime, timedelta

from telegram.ext import ContextTypes

from bot.config import settings
from bot.constants import UNLIMITED_REMINDERS
from bot.database.tasks import get_due_tasks, update_after_reminder
from bot.utils.dates import datetime_from_db, format_datetime

logger = logging.getLogger(__name__)


async def send_due_reminders(context: ContextTypes.DEFAULT_TYPE) -> None:
    now = datetime.now(settings.timezone)

    for task in get_due_tasks(now):
        await _send_one_reminder(context, task, now)


async def _send_one_reminder(context, task, now: datetime) -> None:
    deadline = datetime_from_db(task["deadline_at"])
    reminders_sent = task["reminders_sent"] + 1
    max_reminders = task["max_reminders"]

    try:
        await context.bot.send_message(
            chat_id=task["chat_id"],
            text=_build_reminder_message(
                task, deadline, reminders_sent, max_reminders
            ),
        )
    except Exception:
        logger.exception("Не вдалося надіслати нагадування task_id=%s", task["id"])
        return

    next_reminder = _get_next_reminder(task, now, deadline, reminders_sent)
    is_active = next_reminder is not None
    update_after_reminder(
        task_id=task["id"],
        reminders_sent=reminders_sent,
        next_reminder=next_reminder,
        active=is_active,
    )


def _build_reminder_message(
    task, deadline: datetime, sent: int, max_reminders: int
) -> str:
    total = "∞" if max_reminders == UNLIMITED_REMINDERS else str(max_reminders)
    return (
        "⏰ Нагадування про дедлайн!\n\n"
        f"📚 Предмет: {task['subject']}\n"
        f"📝 Робота: {task['title']}\n"
        f"🗓 Дедлайн: {format_datetime(deadline)}\n"
        f"🔔 Нагадування {sent} з {total}"
    )


def _get_next_reminder(
    task, now: datetime, deadline: datetime, reminders_sent: int
) -> datetime | None:
    max_reminders = task["max_reminders"]
    if reminders_sent >= max_reminders or deadline <= now:
        return None

    hour, minute = map(int, task["daily_time"].split(":"))
    next_reminder = now.replace(
        hour=hour, minute=minute, second=0, microsecond=0
    ) + timedelta(days=1)

    if next_reminder >= deadline:
        return None

    return next_reminder
