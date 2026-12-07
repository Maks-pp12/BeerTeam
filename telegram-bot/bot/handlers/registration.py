from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
)

from bot.handlers.add_deadline import build_add_deadline_conversation
from bot.handlers.deadlines import show_tasks, task_action
from bot.handlers.start import back_to_menu, show_help, start


def register_handlers(application: Application) -> None:
    application.add_handler(CommandHandler("start", start))
    application.add_handler(build_add_deadline_conversation())
    application.add_handler(CallbackQueryHandler(show_tasks, pattern="^list$"))
    application.add_handler(CallbackQueryHandler(show_help, pattern="^help$"))
    application.add_handler(
        CallbackQueryHandler(task_action, pattern=r"^(done|delete):\d+$")
    )
    application.add_handler(CallbackQueryHandler(back_to_menu, pattern="^back$"))
