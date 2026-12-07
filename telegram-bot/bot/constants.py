SUBJECTS = [
    "Дискретна математика",
    "Бази даних",
    "Операційні системи",
    "Вища математика",
    "Основи програмування",
]

# Стани діалогу додавання дедлайну
(
    CHOOSE_SUBJECT,
    ENTER_TITLE,
    ENTER_DATE,
    ENTER_DEADLINE_TIME,
    CHOOSE_MODE,
    CHOOSE_LEAD,
    ENTER_DAILY_TIME,
    CHOOSE_COUNT,
) = range(8)

MODE_BEFORE = "before"
MODE_DAILY = "daily"
UNLIMITED_REMINDERS = 999
