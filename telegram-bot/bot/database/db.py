import sqlite3

from bot.config import settings


def connect() -> sqlite3.Connection:
    connection = sqlite3.connect(settings.database_path)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with connect() as db:
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id INTEGER NOT NULL,
                subject TEXT NOT NULL,
                title TEXT NOT NULL,
                deadline_at TEXT NOT NULL,
                mode TEXT NOT NULL,
                lead_minutes INTEGER,
                daily_time TEXT NOT NULL,
                max_reminders INTEGER NOT NULL,
                reminders_sent INTEGER NOT NULL DEFAULT 0,
                next_reminder_at TEXT,
                active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            )
            """
        )
        db.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_tasks_due
            ON tasks(active, next_reminder_at)
            """
        )
