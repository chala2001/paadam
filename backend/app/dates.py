from datetime import date, datetime
from zoneinfo import ZoneInfo

COLOMBO = ZoneInfo("Asia/Colombo")


def today_colombo() -> date:
    return datetime.now(COLOMBO).date()
