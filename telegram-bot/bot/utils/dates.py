from datetime import datetime

from bot.config import settings


def datetime_to_db(value: datetime) -> str:
    return value.astimezone(settings.timezone).isoformat()


def datetime_from_db(value: str) -> datetime:
    return datetime.fromisoformat(value).astimezone(settings.timezone)


def format_datetime(value: datetime) -> str:
    return value.astimezone(settings.timezone).strftime("%d.%m.%Y о %H:%M")
