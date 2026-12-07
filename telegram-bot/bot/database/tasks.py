from datetime import datetime, timedelta

from bot.config import settings
from bot.constants import MODE_BEFORE
from bot.database.db import connect
from bot.utils.dates import datetime_to_db


def get_task(task_id: int, chat_id: int):
    with connect() as db:
        return db.execute(
            "SELECT * FROM tasks WHERE id = ? AND chat_id = ?",
            (task_id, chat_id),
        ).fetchone()


def get_active_tasks(chat_id: int):
    with connect() as db:
        return db.execute(
            """
            SELECT * FROM tasks
            WHERE chat_id = ? AND active = 1
            ORDER BY deadline_at
            """,
            (chat_id,),
        ).fetchall()


def create_task(
    chat_id: int,
    subject: str,
    title: str,
    deadline: datetime,
    mode: str,
    lead_minutes: int | None,
    daily_time: str,
    max_reminders: int,
) -> int:
    now = datetime.now(settings.timezone)
    first_reminder = _get_first_reminder(
        now, deadline, mode, lead_minutes, daily_time
    )

    with connect() as db:
        cursor = db.execute(
            """
            INSERT INTO tasks (
                chat_id, subject, title, deadline_at, mode, lead_minutes,
                daily_time, max_reminders, next_reminder_at, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                chat_id,
                subject,
                title,
                datetime_to_db(deadline),
                mode,
                lead_minutes,
                daily_time,
                max_reminders,
                datetime_to_db(first_reminder),
                datetime_to_db(now),
            ),
        )
        return int(cursor.lastrowid)


def mark_task_done(task_id: int, chat_id: int) -> None:
    with connect() as db:
        db.execute(
            """
            UPDATE tasks
            SET active = 0, next_reminder_at = NULL
            WHERE id = ? AND chat_id = ?
            """,
            (task_id, chat_id),
        )


def delete_task(task_id: int, chat_id: int) -> None:
    with connect() as db:
        db.execute(
            "DELETE FROM tasks WHERE id = ? AND chat_id = ?",
            (task_id, chat_id),
        )


def get_due_tasks(now: datetime):
    with connect() as db:
        return db.execute(
            """
            SELECT * FROM tasks
            WHERE active = 1
              AND next_reminder_at IS NOT NULL
              AND next_reminder_at <= ?
            """,
            (datetime_to_db(now),),
        ).fetchall()


def update_after_reminder(
    task_id: int,
    reminders_sent: int,
    next_reminder: datetime | None,
    active: bool,
) -> None:
    with connect() as db:
        db.execute(
            """
            UPDATE tasks
            SET reminders_sent = ?, next_reminder_at = ?, active = ?
            WHERE id = ?
            """,
            (
                reminders_sent,
                datetime_to_db(next_reminder) if next_reminder else None,
                int(active),
                task_id,
            ),
        )


def _get_first_reminder(
    now: datetime,
    deadline: datetime,
    mode: str,
    lead_minutes: int | None,
    daily_time: str,
) -> datetime:
    if mode == MODE_BEFORE:
        first = deadline - timedelta(minutes=lead_minutes or 0)
        return first if first > now else now + timedelta(seconds=15)

    hour, minute = map(int, daily_time.split(":"))
    candidate = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if candidate <= now:
        candidate += timedelta(days=1)
    return min(candidate, deadline)
