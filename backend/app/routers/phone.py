from datetime import date, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import dates
from app.auth import current_user, get_settings
from app.config import Settings
from app.db import get_db
from app.errors import ApiError
from app.models import PhoneLog, User
from app.schemas import PhoneApp, PhoneDay, PhoneSet
from app.services.push import send_phone_limit

router = APIRouter()

DEFAULT_APPS = ["TikTok", "YouTube", "WhatsApp", "Games"]
MAX_DAYS_BACK = 7
LOOKBACK_DAYS = 29


def phone_day(db: Session, user: User, day: date) -> PhoneDay:
    rows = db.execute(
        select(PhoneLog.day, PhoneLog.app, PhoneLog.minutes).where(
            PhoneLog.user_id == user.id,
            PhoneLog.day >= day - timedelta(days=LOOKBACK_DAYS),
            PhoneLog.day <= day,
        )
    ).all()
    names = {name.lower(): name for name in DEFAULT_APPS}
    for _, app, _ in sorted(rows, key=lambda r: (r.day, r.app)):
        names.setdefault(app.lower(), app)
    minutes: dict[str, int] = {}
    for logged_day, app, value in rows:
        if logged_day == day:
            minutes[app.lower()] = minutes.get(app.lower(), 0) + value
    defaults = [n.lower() for n in DEFAULT_APPS]
    order = defaults + sorted(k for k in names if k not in defaults)
    apps = [PhoneApp(app=names[key], minutes=minutes.get(key, 0)) for key in order]
    return PhoneDay(day=day, limit=user.daily_phone_minutes, total=sum(a.minutes for a in apps), apps=apps)


@router.get("/phone")
def get_phone(
    day: date | None = None, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> PhoneDay:
    return phone_day(db, user, day or dates.today_colombo())


@router.put("/phone")
def set_phone(
    body: PhoneSet,
    background: BackgroundTasks,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> PhoneDay:
    today = dates.today_colombo()
    if body.day > today or body.day < today - timedelta(days=MAX_DAYS_BACK):
        raise ApiError(422, "INVALID", "Day must be today or up to 7 days before.")
    key = body.app.lower()
    db.refresh(user, with_for_update=True)
    logs = db.scalars(
        select(PhoneLog).where(PhoneLog.user_id == user.id, PhoneLog.day == body.day).order_by(PhoneLog.app)
    ).all()
    row = next((r for r in logs if r.app.lower() == key), None)
    before = sum(r.minutes for r in logs)
    after = before - (row.minutes if row is not None else 0) + body.minutes
    if row is not None:
        row.minutes = body.minutes
    else:
        name = next((n for n in DEFAULT_APPS if n.lower() == key), body.app)
        db.add(PhoneLog(user_id=user.id, day=body.day, app=name, minutes=body.minutes))
    db.commit()
    result = phone_day(db, user, body.day)
    limit = user.daily_phone_minutes
    if settings.push_enabled and user.push_phone and body.day == today and before <= limit < after:
        db.commit()
        background.add_task(send_phone_limit, db.get_bind(), settings, user.id, today, after - limit)
    return result
