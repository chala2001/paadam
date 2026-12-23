from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

COLOMBO = ZoneInfo("Asia/Colombo")


def now_colombo() -> datetime:
    return datetime.now(COLOMBO)


def today_colombo() -> date:
    return now_colombo().date()


def week_start(today: date) -> date:
    return today - timedelta(days=today.weekday())
