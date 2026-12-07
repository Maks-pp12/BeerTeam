import os
from dataclasses import dataclass
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    bot_token: str = os.getenv("BOT_TOKEN", "")
    database_path: str = os.getenv("DB_PATH", "reminders.db")
    timezone_name: str = os.getenv("TIMEZONE", "Europe/Kyiv")
    reminder_check_interval: int = int(os.getenv("REMINDER_CHECK_INTERVAL", "30"))

    @property
    def timezone(self) -> ZoneInfo:
        return ZoneInfo(self.timezone_name)


settings = Settings()
