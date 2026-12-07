from telegram.ext import Application

from bot.config import settings
from bot.database.db import init_db
from bot.handlers.registration import register_handlers
from bot.services.reminders import send_due_reminders


async def post_init(application: Application) -> None:
    init_db()
    application.job_queue.run_repeating(
        send_due_reminders,
        interval=settings.reminder_check_interval,
        first=5,
    )


def main() -> None:
    if not settings.bot_token:
        raise RuntimeError(
            "Не знайдено BOT_TOKEN. Створи файл .env на основі .env.example."
        )

    init_db()
    application = (
        Application.builder()
        .token(settings.bot_token)
        .post_init(post_init)
        .build()
    )

    register_handlers(application)
    application.run_polling()


if __name__ == "__main__":
    main()
