from telegram import InlineKeyboardButton, InlineKeyboardMarkup

from bot.constants import SUBJECTS


def main_menu() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [InlineKeyboardButton("➕ Додати дедлайн", callback_data="add")],
            [InlineKeyboardButton("📚 Мої дедлайни", callback_data="list")],
            [InlineKeyboardButton("ℹ️ Як це працює", callback_data="help")],
        ]
    )


def subjects_menu() -> InlineKeyboardMarkup:
    rows = [
        [InlineKeyboardButton(subject, callback_data=f"subject:{index}")]
        for index, subject in enumerate(SUBJECTS)
    ]
    rows.append([InlineKeyboardButton("Скасувати", callback_data="cancel")])
    return InlineKeyboardMarkup(rows)


def reminder_mode_menu() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [InlineKeyboardButton("⏳ За певний час до дедлайну", callback_data="mode:before")],
            [InlineKeyboardButton("📅 Щодня у вибраний час", callback_data="mode:daily")],
            [InlineKeyboardButton("Скасувати", callback_data="cancel")],
        ]
    )


def lead_time_menu() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton("За 1 годину", callback_data="lead:60"),
                InlineKeyboardButton("За 3 години", callback_data="lead:180"),
            ],
            [
                InlineKeyboardButton("За 6 годин", callback_data="lead:360"),
                InlineKeyboardButton("За 12 годин", callback_data="lead:720"),
            ],
            [
                InlineKeyboardButton("За 1 день", callback_data="lead:1440"),
                InlineKeyboardButton("За 2 дні", callback_data="lead:2880"),
            ],
            [
                InlineKeyboardButton("За 3 дні", callback_data="lead:4320"),
                InlineKeyboardButton("За тиждень", callback_data="lead:10080"),
            ],
        ]
    )


def reminder_count_menu() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton("1 раз", callback_data="count:1"),
                InlineKeyboardButton("2 рази", callback_data="count:2"),
            ],
            [
                InlineKeyboardButton("3 рази", callback_data="count:3"),
                InlineKeyboardButton("5 разів", callback_data="count:5"),
            ],
            [
                InlineKeyboardButton("7 разів", callback_data="count:7"),
                InlineKeyboardButton("До дедлайну", callback_data="count:999"),
            ],
        ]
    )


def task_list_menu(tasks) -> InlineKeyboardMarkup:
    rows = [
        [
            InlineKeyboardButton(
                f"Позначити зданим: #{task['id']}",
                callback_data=f"done:{task['id']}",
            )
        ]
        for task in tasks
    ]
    rows.append([InlineKeyboardButton("⬅️ Меню", callback_data="back")])
    return InlineKeyboardMarkup(rows)
