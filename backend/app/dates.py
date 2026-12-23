from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

COLOMBO = ZoneInfo("Asia/Colombo")


def today_colombo() -> date:
    return datetime.now(COLOMBO).date()


def week_start(today: date) -> date:
    return today - timedelta(days=today.weekday())
